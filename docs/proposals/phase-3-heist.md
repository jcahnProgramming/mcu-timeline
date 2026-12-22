# Proposal: Infinity War, Endgame and the time heist

Status: **proposal, for the owner to decide on.** Nothing here is built or tagged yet. Written 2026-12-21 on
`data/0.11.2-phase-3`, before Avengers: Infinity War (2018) and Avengers: Endgame (2019) are entered.

The two films do things the data hasn't had to hold yet. People travel through time and meet their younger selves.
The same object is in two years at once. Thanos, Gamora and Nebula come from another timeline. Half of all living things
vanish for five years. This proposal says how each of those would be written down, what the shield hides, and where
the current schema can't say it honestly.

## What we read, and how well

| Claim | Read in | How well |
| --- | --- | --- |
| Heist trips: who goes where, who takes what from whom | Wikipedia, *Avengers: Endgame*, plot | Plot read in full, up to Steve passing on the shield |
| Endgame's rule that changing the past starts another reality | Same page: Banner says changing the past "will not affect the present" because it makes alternate realities | Read. The Ancient One's longer explanation, and the line about putting the stones back, weren't in the text we got |
| Alternate Thanos, Gamora and Nebula "from 2014" | Wikipedia, *Multiverse (Marvel Cinematic Universe)*, Endgame section | Read. Its "2014 branch" subsection came only as a summary |
| Steve stays with Peggy "in 1949" | Same page | Read, but the page didn't say where the year comes from |
| The TVA says the Avengers' time travel was meant to happen, unlike Loki's escape | *Loki* S1E1, through Wikipedia's article on the episode and recaps | Seen in search results only. Must be checked in the article before we lean on it |
| Directors and writers disagree about Steve's ending | /Film, GameSpot and others, 2019 and 2021 | Search results only. The articles themselves weren't opened |
| Timeline book dates: Infinity War and Ant-Man and the Wasp in spring 2018, Endgame in autumn 2023, Far From Home in summer 2024 | Wikipedia, *Marvel Cinematic Universe timeline* | Only as a summary of the book's table. Must be checked when tagging |
| Disney+ order: Ant-Man and the Wasp 42, Infinity War 43, Endgame 44, Far From Home 51 | Same page | Only as a summary. This fits Loki S1E1's existing key, 45010 |
| Feige: the book covers only the Sacred Timeline, through Phase 4 | Multiverse page, quoting the book's foreword | Read |

The MCU wiki still turns automated readers away, so tagging will rest on Wikipedia, as Phase 3 has so far. Anything
above marked "summary" or "search results" gets read properly before it goes into a `source`.

---

## 1. The time heist, trip by trip

**Which universe.** The heist itself goes in the **Sacred Timeline** (`universe-earth-616`). Two things point there. The
TVA in *Loki* S1E1 says the Avengers' trip was meant to happen and Loki's escape wasn't (to be checked, see above). The
film's own rule is that taking a stone splits time, and Banner's plan is to put each stone back at the moment it was taken.
Only two things go elsewhere. Loki's escape in 2012 already sits in `universe-loki-2012-branch`. 2014 Thanos learning the
future starts a new branch (section 2).

**Dates.** Each trip goes back to a moment an earlier film already shows, and the film names the year. So each segment is
`official` from `source-in-title`, read through Wikipedia, at **year precision**. We don't copy the season of the earlier
film (`Spring 2012`, `Fall 2013`): saying Endgame's visit falls on that same day would be our own reasoning.

Ids below are proposals. The title ids are `film-avengers-infinity-war-2018` and `film-avengers-endgame-2019`.

### Setting off (2023)

| Segment | Name (draft) | When | Universe |
| --- | --- | --- | --- |
| `…/time-machine` | The Avengers set off into the past | 2023, year | Sacred Timeline |

This is the segment travellers point back to (see "travellers" in section 7).

### 2012, New York

| Segment | Name (draft) | When | Universe | Notes |
| --- | --- | --- | --- | --- |
| `…/2012-sanctum` | {Hulk\|character-hulk} asks for {the Time Stone\|item-time-stone} | 2012, year | Sacred Timeline | The Ancient One gives it on his promise to bring it back |
| `…/2012-elevator` | {Steve Rogers\|character-captain-america} takes {the sceptre\|item-lokis-sceptre} in a lift | 2012, year | Sacred Timeline | From Hydra agents. Then he fights his own 2012 self |
| `…/2012-lobby` | {The Tesseract\|item-tesseract/2012} slips away in Stark Tower | 2012, year | Sacred Timeline, crossover to Loki's 2012 branch | Tony and Scott fail, and Loki gets away with it |

`…/2012-lobby` shows the same moment as `series-loki/s01/e01/tesseract-escape`. *Loki* reuses Endgame's footage, as the
filming note there already says. Endgame came first. See decision 3 for what that means for Loki's 2012 variant.

### 2013, Asgard

| Segment | Name (draft) | When | Universe | Notes |
| --- | --- | --- | --- | --- |
| `…/2013-asgard` | {Rocket\|character-rocket} draws {the Aether\|item-reality-stone} out of Jane Foster | 2013, year | Sacred Timeline | Thor talks to his mother, and calls Mjolnir to him |

### 2014, Morag and Vormir

| Segment | Name (draft) | When | Universe | Notes |
| --- | --- | --- | --- | --- |
| `…/2014-morag` | {War Machine\|character-war-machine} takes {the Orb\|item-the-orb} before Quill can | 2014, year | Sacred Timeline | Nebula is with him, and knocks Quill out |
| `…/2014-vormir` | Two Avengers climb Vormir for {the Soul Stone\|item-soul-stone} | 2014, year | Sacred Timeline | Natasha dies so that Clint gets it |
| `…/2014-sanctuary` | Thanos learns what his future holds | 2014, year | **2014 branch** (new) | Where the branch starts. Nebula of 2023 is caught, and Nebula of 2014 takes her place |

Whether Nebula is caught on Morag or aboard Sanctuary II decides how `…/2014-morag` and `…/2014-sanctuary` divide. We
read only that 2014 Thanos "captures her". To check when tagging.

### 1970, Camp Lehigh

| Segment | Name (draft) | When | Universe | Notes |
| --- | --- | --- | --- | --- |
| `…/1970-camp-lehigh` | Tony and Steve take {the Tesseract\|item-tesseract/616} in 1970 | 1970, year | Sacred Timeline | Tony meets his father, Howard. Steve takes Pym Particles from Hank Pym and sees Peggy Carter |

1970 rests on the plot summary. If the film has a caption with the place and year, the `as_stated` will say so.

### Back in 2023, and Steve's trips afterwards

| Segment | Name (draft) | When | Universe |
| --- | --- | --- | --- |
| `…/gauntlet` | Hulk brings back everyone who vanished | 2023, year | Sacred Timeline |
| `…/attack` | A ship from 2014 bombs the Avengers' base | 2023, year | Sacred Timeline |
| `…/battle` | Every hero comes back for one last battle | 2023, year | Sacred Timeline |
| `…/funeral` | Tony Stark's friends say goodbye | 2023, year | Sacred Timeline |
| `…/steve-leaves` | Steve sets off to put the stones back | 2023, year | Sacred Timeline |
| `…/peggy` | Steve and Peggy dance at last | about 1949, fan-placed | **Disputed**, see section 2 |
| `…/bench` | An old man gives Sam Wilson the shield | 2023, year | Sacred Timeline |

**The return trips aren't shown.** The film has Steve leave and come back old, and the plot summary says he returned the
stones and Mjolnir. So we make **no segment for each return**. That would be a scene we invented. Each return is written
in the segment where the thing was first taken, as a custody record with `how: returned` and the text "Steve brings it
back later (not shown)". It sits there because it lands at that moment in the world's time.

| Destination | What goes back | Recorded in |
| --- | --- | --- |
| 1970 Camp Lehigh | The Tesseract | `…/1970-camp-lehigh` |
| 2012 New York | The Time Stone to the Ancient One, the sceptre to the Hydra agents | `…/2012-sanctum`, `…/2012-elevator` |
| 2013 Asgard | The Aether into Jane Foster, and Mjolnir | `…/2013-asgard` |
| 2014 Morag | The Orb | `…/2014-morag` |
| 2014 Vormir | The Soul Stone | `…/2014-vormir` |

Nothing says where the Pym Particles went, so they get no record.

---

## 2. Branches

| Branch | Universe | Who says so | Standing |
| --- | --- | --- | --- |
| **2012**: Loki escapes with the Tesseract | `universe-loki-2012-branch`, already there | *Loki* S1E1 (`source-marvel-loki-e1-report`, `source-wikipedia-loki-s01e01`); the Multiverse page cites the *Loki* trailer | **Official**: the series says it |
| **2014**: Thanos, Gamora, Nebula and Sanctuary II leave for 2023 | New: `universe-2014-branch` | Endgame shows them leave; the film's rule is that changing the past makes another reality; the Multiverse page calls them "alternate versions … from 2014" | **Our reasoning from the film's rule.** No source we read numbers or names this timeline |
| **2013**: Rocket takes the Aether, Thor takes Mjolnir | none | Both go back, and the writers say only a stone that stays out makes a branch (/Film, 2019) | **No branch.** The Multiverse page names none |
| **1970 and the other 2012 thefts** | none | All the stones go back | **No branch** |
| **Steve's life with Peggy** | disputed | See below | **Disputed** |

**The new universe.** We would add `universe-2014-branch`: `kind: branch`, `parent: universe-earth-616`, `canon_set: canon-mcu`,
`designation: null`, `lane_order: 21`, with a lane in `DESIGN_LANES`, and a Compendium entry `concept-2014-branch` with `universe`
set. Its name and description are **always shown**, so they say only what it is: "The 2014 branch", "A timeline that split
off from the main one in 2014." (Decision 1.) A note on `…/2014-sanctuary` says that putting it there is our reading of the
film's rule, as `series-loki/s01/e01/aix-en-provence` already does for its universe.

**A branch shares everything before its split.** We don't copy GotG's 2014 into the branch. Its past is the Sacred
Timeline's, and nothing after the split is shown there except what leaves it.

### Steve Rogers's ending

| Who | Says | Read in |
| --- | --- | --- |
| The film | Steve leaves to return the stones and doesn't come back on the platform. An old Steve is sitting nearby, in 2023, in the Sacred Timeline | Wikipedia plot |
| Joe and Anthony Russo, directors (2019; Joe again in 2021) | Living in the past would make a branch. He lived there, then came back to give Sam the shield. In 2021: in that branch there would be a second Steve, frozen in the ice | /Film, ["Captain America's ending created a branch reality"](https://www.slashfilm.com/567418/avengers-endgame-old-captain-america-branch-reality/) and ["Directors definitively answer…"](https://www.slashfilm.com/579382/avengers-endgame-timeline-steve-rogers/) (search results only) |
| Christopher Markus and Stephen McFeely, writers (2019) | He stayed in the main timeline, which then had two Steves, one in the ice. Only a stone left out of its time makes a branch | /Film, ["Writers disagree with directors"](https://www.slashfilm.com/566188/endgame-time-travel-writers/); [GameSpot](https://www.gamespot.com/articles/avengers-endgames-directors-and-writers-seem-to-di/1100-6466690/) (search results only) |
| Marvel's timeline book | Feige's foreword says the book covers the Sacred Timeline only. We haven't found whether it lists the dance | Multiverse page |

**Proposal.** Put `…/peggy` in the **Sacred Timeline**, because that is where the film shows old Steve end up, and
mark the segment **disputed** (a new `placement` value, section 7). The note says who says what and which we use:
"The writers say he stayed in the main timeline; the directors say he lived in a branch of his own. The film shows him
back in this one, so we put it here." We don't create a "Steve's branch" universe for one reading. If the owner would rather
give the directors' reading a lane, that is decision 2.

The year: the Multiverse page says 1949 and gives no source we can see. So it is **fan-placed**, at
`{ start: 1949, precision: year }` if we find who says 1949, or else approximate across the late 1940s, with the reason.

**How a disputed placement is shown.** On the timeline it looks like a fan-placed segment, with the word "Disputed" in
place of "Fan-placed", and a meaning in `terms.ts`: "Sources with standing disagree about where or when this goes. The note
says who says what, and which we chose." It is never drawn twice.

---

## 3. Variants

The rule: **a variant is a separate person or thing with its own future.** Someone visiting their own past is not a
variant: they are the same person, travelling (section 7). So the Avengers who travel, their younger selves, and old
Steve are **not** variants.

| Entry | Variants | Universe | `introduced_by` | `comes_from` | Own page |
| --- | --- | --- | --- | --- | --- |
| Thanos | `character-thanos/616` | Sacred Timeline | none | none | no |
| | `character-thanos/2014` | 2014 branch | `film-avengers-endgame-2019` | `/616`, at `…/2014-sanctuary`, `branch` | no |
| Gamora | `character-gamora/616`, `/2014` | as above | as above | as above | **`/2014` yes** (decision 4): later films follow her |
| Nebula | `character-nebula/616`, `/2014` | as above | as above | as above | no |
| Ebony Maw, Proxima Midnight, Corvus Glaive, Cull Obsidian | `/616`, `/2014` each | as above | as above | as above | no |
| Sanctuary II | `item-sanctuary-ii/616`, `/2014` | as above | as above | as above | no |
| Thanos's armour | `item-thanos-armour/616`, `/2014` | as above | as above | as above | no |
| Loki | `character-loki/2012`, already there | Loki's 2012 branch | **`series-loki/s01/e01`, or Endgame as well** (decision 3) | segment changes to `…/2012-lobby` | unchanged |
| The Tesseract | `item-tesseract/2012`, already there | Loki's 2012 branch | same as Loki | same as Loki | unchanged |
| **Infinity Stones** | **none new** | | | | |

Variant names and descriptions are hidden with the variant, but they still say nothing about who dies:
"Thanos of the Sacred Timeline: the Thanos most of the films follow"; "Thanos from 2014: a younger Thanos who learns his
own future."

**Why no stone variants.** Every stone the Avengers take is the Sacred Timeline's own stone at an earlier point in its
life, and each goes back. One object, visiting another year, is the same entry. That is the case the "travellers" change
in section 7 is for. Giving the stones variants would also mean renaming every existing stone record to `/616` for nothing.
The stones in the TVA's drawer in *Loki* stay as they are.

**What adding the first variants costs.** An entry with variants can never be listed itself, so every existing mention
must name one. Thanos, Gamora, Nebula, Sanctuary II and the armour are named about 74 times across 7 title files (GotG,
GotG Vol. 2, Age of Ultron, The Avengers, Ragnarok, Eternals, Loki), plus Ebony Maw and Proxima Midnight. Nearly all become `/616`. The
build lists each one. Bios on the main entries stay where they are, or move to `/616` where they are about that one.

**Groups don't get variants** (the schema allows them only for characters and items). The Black Order, the Chitauri and
the Outriders are one entry each, and membership names the variant: `{ who: character-ebony-maw/2014, group: group-black-order }`.
So the Black Order gets no `disbanded` event: two of it die at different times.

---

## 4. The Infinity Stones

How to read the tables:

- **Main** is the stone's life in the Sacred Timeline, in world order.
- **Visit** is the same stone after it has been carried to 2023. It is written with `travelled_from` (section 7) and kept in
  a chain of its own, so it doesn't contradict "destroyed in 2018".
- *Existing* rows are already in the data. **Bold** marks an existing record that has to change.
- A gap is unknown and stays unknown.

While a stone is set in something (the Tesseract, the Orb, the sceptre, the Eye, a gauntlet), the record follows
whatever it is set in, as the data already does. Section 7 has the change that would let a stone say "inside the Nano
Gauntlet".

### Space Stone (in the Tesseract until 2018)

| Chain | Year | Segment | Holder | How | From |
| --- | --- | --- | --- | --- | --- |
| Main | 1942–1945 | *existing, First Avenger* | church keeper → Schmidt → lost → Howard Stark | | |
| Main | 1970 | `…/1970-camp-lehigh` | S.H.I.E.L.D. | unknown (nothing shows how it got there) | |
| Main | 1970 | same | Iron Man | taken | S.H.I.E.L.D. |
| Main | 1970 | same | S.H.I.E.L.D. | returned (not shown) | Captain America |
| Main | 1989 | *existing, Captain Marvel* | Wendy Lawson | **`held` → `unknown`**: "held" may only be first | |
| Main | 1995–2013 | *existing* | … Fury → Loki → Selvig → Thor → the Asgardians | | |
| Main | 2012 | `…/2012-lobby` | | | The branch splits off here. Its cube is `item-tesseract/2012` |
| Main | 2017 | *existing, Ragnarok* | Loki | taken, no `from` (the Ragnarok fix) | |
| Main | 2018 | IW `…/statesman` | Thanos `/616` | given | Loki, who hands it over to save Thor |
| Main | 2018 | same | the Tesseract: nobody | destroyed | Thanos crushes it |
| Main | 2018 | same | Space Stone: Thanos `/616` | held, the stone's first record | |
| Main | 2018 | `…/wakanda`, `…/garden` | Thanos | kept, then **destroyed** | |
| Visit | 2023 | `…/gauntlet` → `…/battle` | Hulk → in the Nano Gauntlet → Tony → Steve | | |
| Branch (2012) | 2012 → outside time | *existing, Loki* | the Avengers → Loki `/2012` → the TVA → Casey → Loki | | The first two records move to `…/2012-lobby` (decision 3) |

### Mind Stone (in the sceptre until 2015)

| Chain | Year | Segment | Holder | How | From |
| --- | --- | --- | --- | --- | --- |
| Main | 2012 | *existing, The Avengers* | the Other → Loki → S.H.I.E.L.D. → Loki → Black Widow | | |
| Main | 2012 | `…/2012-elevator` | Hydra (its agents in the lift) | unknown | |
| Main | 2012 | same | Captain America | taken | Hydra |
| Main | 2012 | same | Hydra | returned (not shown) | Captain America |
| Main | 2014–2016 | *existing* | Strucker → Tony → Ultron → stone out → Vision | | |
| Main | 2018 | IW `…/wakanda` | nobody | destroyed | Wanda destroys it in Vision's head |
| Main | 2018 | same | Vision | restored | Thanos turns time back |
| Main | 2018 | same | Thanos `/616` | taken | Vision, who dies |
| Main | 2018 | Endgame `…/garden` | nobody | destroyed | |
| Visit | 2023 | as for Space | | | |

`…/2012-elevator` and *The Avengers*' `/new-york` are both 2012, so the new records need `after: film-the-avengers-2012/new-york`.

### Reality Stone (the Aether)

| Chain | Year | Segment | Holder | How | From |
| --- | --- | --- | --- | --- | --- |
| Main | 2013 | *existing, Dark World* `/aether` | Jane Foster | found | |
| Main | 2013 | `…/2013-asgard`, `after: …/aether` | Rocket | taken | Jane Foster |
| Main | 2013 | same | Jane Foster | returned (not shown) | Captain America |
| Main | 2013 | *existing* `/asgard-attacked` on | Jane → Malekith → the Asgardians → the Collector | | **needs `after: …/2013-asgard`** |
| Main | 2018 | IW `…/knowhere` | Thanos `/616` | taken | the Collector |
| Main | 2018 | `…/wakanda`, `…/garden` | kept, then destroyed | | |
| Visit | 2023 | as for Space | | | |

### Power Stone (in the Orb)

| Chain | Year | Segment | Holder | How | From |
| --- | --- | --- | --- | --- | --- |
| Main | 2014 | `…/2014-morag` | nobody | held (it lies in the temple) | |
| Main | 2014 | same | War Machine | found | nobody |
| Main | 2014 | same | nobody | returned (not shown) | Captain America |
| Main | 2014 | *existing, GotG* `/morag` on | Star-Lord → … → the Nova Corps | | **needs `after: …/2014-morag`** |
| Main | 2018 | IW `…/statesman` | Thanos `/616` | taken | the Nova Corps. He took it from Xandar before the film, and it is in his gauntlet when it opens. The source must say so |
| Main | 2018 | `…/wakanda`, `…/garden` | kept, then destroyed | | |
| Visit | 2023 | as for Space | | | |

### Soul Stone (new entry, `item-soul-stone`)

| Chain | Year | Segment | Holder | How | From |
| --- | --- | --- | --- | --- | --- |
| Main | 2014 | `…/2014-vormir` | nobody | held | |
| Main | 2014 | same | Hawkeye | found | nobody. Natasha dies for it |
| Main | 2014 | same | nobody | returned (not shown) | Captain America |
| Main | 2018 | IW `…/vormir` | Thanos `/616` | found | nobody. Gamora dies for it |
| Main | 2018 | `…/wakanda`, `…/garden` | kept, then destroyed | | |
| Visit | 2023 | as for Space | | | |

Johann Schmidt guards the stone on Vormir, but he doesn't hold it, so he is under `appears` and not under custody.

### Time Stone (in the Eye of Agamotto)

| Chain | Year | Segment | Holder | How | From |
| --- | --- | --- | --- | --- | --- |
| Main | 2012 | `…/2012-sanctum` | the Ancient One | held | |
| Main | 2012 | same | Hulk | given | the Ancient One |
| Main | 2012 | same | the Ancient One | returned (not shown) | Captain America |
| Main | 2016 | *existing, Doctor Strange* `/theft` on | **`held` → `unknown`** for the Masters, since it is no longer the first record | | |
| Main | 2018 | IW `…/sanctum` | Doctor Strange | unknown (the film doesn't show him get it back) | |
| Main | 2018 | IW `…/titan` | Thanos `/616` | given | Strange |
| Main | 2018 | `…/wakanda`, `…/garden` | kept, then destroyed | | |
| Visit | 2023 | as for Space | | | |

The Eye of Agamotto follows the same rows wherever a source says it went with the stone.

### Unknown gaps that stay gaps

The Tesseract from 1945 to 1970 and from 1970 to 1989. The Orb before 2014. The Soul Stone before 2014. The Time Stone
before 2012. The Mind Stone from 2012 to 2014, as now. All the stones in the 2014 branch after it splits (nothing shows them).

### Things that aren't stones, but travel too

- **Mjolnir.** Destroyed in 2017 (Ragnarok). Thor brings the 2013 hammer to 2023, Steve lifts it in the battle, and Steve
  takes it back to 2013. It works the same way: main chain plus a visit.
- **The Nano Gauntlet** (new entry). Made in 2023, used by Hulk, then by Thanos `/2014` and Tony. Its chain is 2023 only.
- **Captain America's shield.** Thanos `/2014` breaks it in the battle, and old Steve gives Sam a whole one. Nothing we
  read says whether it is the same shield (decision 8).

---

## 5. The Blip

**Recording who vanishes.** A `blip` event for each person a title shows vanishing, or says has vanished, in that segment,
with a source. An `unblip` in the segment where they are back. No list of "everyone who vanished" is worked out.

| Shown in | Who |
| --- | --- |
| IW `…/wakanda` and `…/titan` | Bucky, T'Challa, Groot, Wanda, Sam, Mantis, Drax, Quill, Strange, Peter Parker. To be checked against the plot |
| IW `…/fury` (after the credits) | Nick Fury, Maria Hill |
| Ant-Man and the Wasp, mid-credits | Hank Pym, Janet van Dyne, Hope van Dyne. Scott is left in the Quantum Realm (`missing`) |
| Endgame `…/barton-farm` (2018) | Laura, Lila, Cooper and Nathaniel Barton |
| Endgame `…/gauntlet` and `…/battle` | `unblip`, for each of those seen back |
| Far From Home (2024) | Peter's friends and aunt, by what the film says |

- **Fury is recorded twice at the moment.** `film-captain-marvel-2019/pager` has his `blip`. Once IW's credits scene is
  in, the event moves there, where he vanishes. The pager scene keeps the text in its note.
- **When only a later title says it** (Far From Home on May Parker or Ned), the event would land in 2024. Decision 6.

**The five years.** One Endgame segment covers them: `…/five-years`, "Half of all life stays gone for five years",
`{ start: 2018, end: 2023, precision: year }`, official from the film's "five years later" caption. A segment is in every
year it covers, so 2019 to 2022 each show it as "Continuing since 2018". The film's own caption is the reason, so this is
not filler.

**How someone who vanished is shown during it.** At present a gap between two parts is unknown, and only three sourced facts
close one. A `blip` followed by an `unblip` is two sourced facts that say where they were: gone. So we propose a
**fourth closer**, drawn as its own state: "Vanished", in `words.ts`, never like unknown or "nothing entered yet". It is
a change to a rule in CLAUDE.md, so decision 5.

---

## 6. Spoiler shield

### What is hidden until Infinity War is ticked

- All its segments, as for any title: names, notes, who is in them, deaths (Loki, Heimdall, Gamora, Vision, half of all
  life), the stones changing hands, the Tesseract crushed, and the snap.
- New bio parts with `revealed_by: film-avengers-infinity-war-2018`: Thanos's plan carried out, Gamora's past with him,
  Vision's end, Schmidt on Vormir.
- `concept-the-blip`'s description is a spoiler, so `{ text: …, revealed_by: film-avengers-infinity-war-2018 }`. Its name
  stays shown, as every name does (decision 7).
- Johann Schmidt's link to Vormir: any alias such as "the Stonekeeper" is `{ name: …, revealed_by: IW }`.
- `item-soul-stone`'s description says only what it is, never what it costs.

### What is hidden until Endgame is ticked

- All its segments: Thanos's death, the stones destroyed, the five years, every heist trip, Natasha's and Tony's deaths,
  Hulk's snap, the battle, and Steve's ending.
- Every `/2014` variant, whole: "A variant from Avengers: Endgame" and the count are all that is left.
- Steve's bio parts about Peggy and old age.

### What stays shown, by design

- The name and description of `universe-2014-branch` and its lane in "Show other universes". They say only that a
  timeline split off in 2014, as Loki's 2012 branch already does.
- That a variant exists. Gamora's page will show "A variant from Avengers: Endgame" to someone who has seen only Infinity
  War. That tells them some Gamora is in Endgame. It is how variants already work (Loki's page says "A variant from
  Loki"), and we keep it, but the owner should know.
- That something is there. A hidden Endgame record in the middle of Jane's Dark World chain shows a "Hidden" slot. That
  is the documented rule.

### Stopping leaks like Ragnarok's

In Ragnarok, Loki takes the Tesseract from the Asgardians. Writing `from: group-asgardians` would have shown the record's
**From** as the Asgardians, whose record comes from The Dark World, to someone who had seen only Ragnarok. The fix then
was to leave `from` out. With the heist, records point backwards much more often. Three guards:

1. **The writing rule**, added to CLAUDE.md: a custody `from`, a `kept` text or an event text names only what **this
   segment itself shows**. A holder known only from another title is left out, and the chain still joins.
2. **A small code guard** in `src/entity/model.ts`: when a record's `from` is the holder of the record before, and that
   record's segment is hidden, show "From: Hidden" and not the name. Build it in the same change as the data.
3. **A test**: `tests/entity.test.ts` already looks for leaks in every entry. It should also try a viewer who has ticked
   only the later title of every pair that shares a chain (Ragnarok without The Dark World, Endgame without Dark World and
   so on), and look for names from the unticked one.

Also:

- `after:` is never drawn. Use it and not `order_unknown`, whose note is drawn.
- Keep the twist out of the **name** where a plainer one works: "Thanos sets the last stone in place" and not "Thanos wipes out
  half of all life". The shield hides names anyway. This is CONTENT.md's own rule.
- `scripts/check-changelog.js` already refuses hidden variant names. The changelog says "Infinity War and Endgame placed and
  tagged in full", never "2014 Gamora".
- `tests/fixtures/leak-check.ts` runs over every new page before release.

---

## 7. What the schema can't say yet

Each item below has the smallest change we can see that would let the data say it. **Nothing here is built yet.** Each
change means `SCHEMA_VERSION` goes up if a file's shape changes, `split.ts` writes it, `files.ts` reads it, and
`tests/split.test.ts` checks it.

| # | The gap | Smallest fix |
| --- | --- | --- |
| G1 | **Travellers.** Steve of 2023 and Steve of 2012 are in one segment. `appears` refuses the same id twice. The 1970 Tesseract is used in 2023, after "destroyed in 2018", and the custody check refuses that order. Thor of 2023 takes Mjolnir from Thor of 2013, and the schema refuses a `from` that is the same as the holder | An optional **`travelled_from: <segment id>`**, the segment they set off from, on an appearance, event, location or membership, and wherever a custody record names a holder, a `from` or the item. The same id may then be listed twice, once with it and once without. Custody chains are kept apart by item plus `travelled_from`. The entity timeline draws a visit on its own row, tagged "From 2023" or "Brought from 1970", and a visit is never "first" |
| G2 | **Putting something back.** Steve puts the Orb back where it lay. The schema refuses `nobody` as a holder for any `how` but `held`, `kept`, `lost`, `destroyed` and `split` | A new `how: returned`: put back where it was taken from. `nobody` is allowed |
| G3 | **A stone in a gauntlet.** Holders can only be characters or groups. The Nano Gauntlet changes hands about six times in the battle, and each stone would need its own record each time (36 or so), or else contradict its `from` | Allow an **item as a holder** when it holds another: shown as "Inside the Nano Gauntlet". The gauntlet's own chain says who has it. Without this, we write all the records by hand |
| G4 | **A disputed universe.** `placement` is `official` or `fan-placed`. Steve's ending is neither | A third value, **`disputed`**, which needs a note, as fan-placed does. Its meaning goes in `terms.ts` |
| G5 | **Vanished, not unknown.** A gap between `blip` and `unblip` is drawn as unknown | Let `blip` → `unblip` close a gap, drawn as "Vanished". Changes a CLAUDE.md rule |
| G6 | **An event a later title tells of.** Far From Home says May vanished in 2018. Its event would land in 2024 | An optional **`at: <segment id>`** on an event: the moment it happened. It is drawn there, and hidden by its own title's tick |
| G7 | **A variant two titles introduce.** Loki's escape is first shown in Endgame and then in *Loki*. `introduced_by` takes one | Let `introduced_by` take a list. The variant is shown once any of them is ticked |
| G8 | **A pruned branch.** The TVA wipes out branches. A concept has no events, so a branch's end can't be recorded | **Not needed for these two films.** Neither shows a branch being pruned. A `pruned` event for `concept` entries can wait for the title that needs it |
| G9 | **A group in two timelines.** Groups have no variants | **Accept it.** Membership names the variant, and no group-wide event is written when the two timelines disagree |
| G10 | **An item crossing universes.** `crosses` is for characters only | **Accept it.** Sanctuary II `/2014` in a Sacred Timeline segment already says where it came from |

**Existing records that will have to change**, for the build to pass once the heist records come before them:

- `film-captain-marvel-2019/lawson-crash`: Lawson's Tesseract record `held` → `unknown`. Its text already says the film doesn't show how.
- `film-doctor-strange-2016/theft`: the Masters' `held` → `unknown` for the Eye and the stone.
- `film-thor-the-dark-world-2013/asgard-attacked` and `film-guardians-of-the-galaxy-2014/morag`: an `after:` naming the heist segment.
- `film-captain-marvel-2019/pager`: Fury's `blip` moves to IW.
- `series-loki/s01/e01/tesseract-escape`: its first two Tesseract records move to `…/2012-lobby`, if decision 3 goes that way.
- About 74 mentions of Thanos, Gamora, Nebula, Sanctuary II and the armour become `/616`, plus Ebony Maw and Proxima Midnight.

---

## 8. Effort

| Work | Size | Note |
| --- | --- | --- |
| G1 to G7: schema, checks, split, files, entity model, words, tests, CLAUDE.md, a `SCHEMA_VERSION` bump | Large | G1 is most of it. It reaches the validator, the custody order, the entity layout and the shield |
| The `/616` changes and the four other existing records | Medium | Mechanical, and the build lists each one |
| Infinity War: about 18 segments, about 30 new entries (Corvus Glaive, Cull Obsidian, Eitri, M'Baku, the Soul Stone, Stormbreaker, the Outriders, Vormir, Titan, the Garden and others) | Large | Like Civil War, the biggest Phase 3 film so far |
| Endgame: about 21 segments, about 20 new entries (the Nano Gauntlet, the time suits, New Asgard, Morgan Stark, the Barton children, Edwin Jarvis and others), six stone chains, the variants | Largest | Nearly every record touches a chain that is already there |

**Recommendation: three sessions, not two.**

1. The model changes G1 to G7, with tests, and the `/616` changes. No new title. This keeps changes to code out of the
   data commits, and each later session's build tells us whether the model holds.
2. Infinity War, plus Ant-Man and the Wasp's mid-credits Blip scene, which comes just before it.
3. Endgame, then Far From Home's returns if there is room.

Captain Marvel's completion and Ant-Man and the Wasp's other segments don't depend on any of this and can go in any session.

---

## Decisions for the owner

1. **The 2014 branch's name.** It is always shown. Proposed: "The 2014 branch", with no Thanos in the name.
2. **Steve's ending.** Proposed: in the Sacred Timeline, marked disputed, with both readings in the note, and no universe of
   its own. The other choice is a "Steve Rogers's branch" lane for the directors' reading.
3. **Who introduces Loki's 2012 variant.** Endgame shows the escape first. Proposed: G7, with both titles introducing it, and
   the escape's two custody records moved to Endgame's segment. Without G7, it stays with *Loki* alone.
4. **Promoted variants.** Proposed: only Gamora `/2014` gets her own page.
5. **"Vanished" closing a gap** (G5). Proposed: yes. It changes the rule that only three facts close one.
6. **Blips that only a later title tells of** (G6). Proposed: `at:`. Otherwise those people show unknown from 2018 to 2023.
7. **Compendium entries whose names are shown.** Proposed: add "The Blip", with its description hidden until IW, and no
   entry for the heist itself. A name like "The Time Heist" would give Endgame away to anyone browsing.
8. **The shield Sam gets.** Proposed: keep one entry and record "unknown" for how old Steve has a shield, with a note that
   nothing says whether it is the one Thanos broke.
9. **The heist's years.** Proposed: year precision only, never copying the earlier film's season.
10. **Three sessions** in place of two, starting with the model changes.

---

## Decisions

The owner's answers, on 2026-12-21. Where one differs from what was proposed above, it says so.

1. **The 2014 branch** is named "The 2014 branch".
2. **Steve's ending** is in the Sacred Timeline, with the new placement `disputed`, both readings in the note, and no universe of
   its own. When it is tagged, check the timeline book for what it says.
3. **Loki's 2012 variant** is introduced by several titles (G7), and shown once any of them is ticked. The escape's custody
   records move into Endgame's segment.
4. **Promoted variants:** only Gamora `/2014` gets a page of her own.
5. **"Vanished"** is a fourth thing that closes a gap (G5). The rule in CLAUDE.md now says four.
6. **Life events get `at:`** (G6).
7. **Changed from the proposal.** "The Blip" must not be visible by name before Infinity War is ticked. Compendium entries take
   `introduced_by`, with the same behaviour as a hidden variant: left out of the list, search, the counts shown, casts, links
   and cards until it is revealed, and covered by the leak check. The Blip is introduced by Infinity War. No entry for the heist.
8. **The shield:** one entry, and `unknown` for how old Steve has a shield.
9. **Changed from the proposal.** A heist segment set inside a scene that another title already dates takes that scene's date
   and precision, by reference: `when: { same_time_as: <segment id> }`, with a note saying where the date comes from. The 2012
   trip takes it from the Battle of New York (`film-the-avengers-2012/new-york`), the 2013 trip from the matching *Thor: The Dark
   World* segment, and Morag in 2014 from *Guardians of the Galaxy*'s opening (`film-guardians-of-the-galaxy-2014/morag`). The
   others keep their own precision.
10. **Three sessions:** the model (session 1), Infinity War (session 2), Endgame (session 3).

### What session 1 found

- **The `/616` changes wait for the data that needs them.** An entry needs at least two variants, and `/2014`'s `introduced_by`
  must name a title in the data, so no `/2014` variant can be written before Endgame is entered. The split happens in session 3,
  for each entry, in the same commit as its `/2014` variant.
- **No id is renamed, so nothing needs an alias.** `character-thanos` stays the entry's id and its page's address; only the
  segments that name it move to `character-thanos/616`, and the build lists every one left over. The alias file refuses an old id
  that is still live, so an alias here would be an error. Saved ticks and share links hold no Compendium ids. A test does the
  split on a copy of the data and checks all of this.
- **Lawson's and Masters' `held` records don't need to change.** `held` is only checked within one segment. It already follows
  records from other titles elsewhere (Bucky's arm, the shield), and the build passes as it is.
- **The Blip, Loki's second introducer, the moved custody records, the `after:` lines and Fury's blip** all name Infinity War or
  Endgame, so they go in with those titles. Each new field is tried meanwhile on a copy of the data, in
  `tests/fixtures/heist-data.ts`.
