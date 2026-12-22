// What the shapes, tags and bands mean: the few in use under the timeline, and all of them in a dialog.
import { useState, type ReactNode } from 'react'
import { TYPE_NAMES } from '../compendium/appearances.ts'
import { Modal } from '../components/Modal.tsx'
import type { AppearanceType, EntryType } from '../data/queries.ts'
import { Shape, SpanFace, TagMark } from './marks.tsx'
import { EVENT_WORDS, HANDOVER_WORDS, LINE_WORDS, SHAPE_WORDS, SPAN_WORDS, TAG_WORDS, TOLD_WORDS, type SpanLook, type TagKind } from './words.ts'

/** What a band means where it isn't about who had something. */
const SPANS_OF: Partial<Record<EntryType, Partial<Record<SpanLook, string>>>> = {
  group: { held: 'Together, or a member', nobody: 'Apart, or not a member' },
  place: { held: 'There', nobody: 'Gone' },
}

/** Only what is on the screen. */
export function KeyRow({ shapes, tags, spans, of, hidden, told }: { shapes: AppearanceType[]; tags: TagKind[]; spans: SpanLook[]; of: EntryType; hidden: boolean; told: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="ent-key">
      <b className="cap">Key</b>
      <ul>
        {shapes.map((type) => <li key={type}><Shape type={type} /> {TYPE_NAMES[type]}</li>)}
        {told && <li><Shape type="told" /> {TOLD_WORDS.name}</li>}
        {hidden && <li><Shape type={null} /> Hidden</li>}
        {spans.map((look) => <li key={look}><Swatch look={look} /> {SPANS_OF[of]?.[look] ?? SPAN_WORDS[look].name}</li>)}
        {tags.map((kind) => <li key={kind}><TagMark kind={kind} />{kind === 'first' && ' earliest part'}{kind === 'hidden' && ' something happens'}</li>)}
      </ul>
      <button type="button" className="text-button" onClick={() => setOpen(true)}>Full key</button>
      {open && <Modal title="Timeline key" onClose={() => setOpen(false)}><FullKey /></Modal>}
    </div>
  )
}

const Swatch = ({ look }: { look: SpanLook }) => (
  <span className={`ent-swatch ent-span-${look}`}><SpanFace look={look} label="" who={null} width={0} /></span>
)

const Words = ({ mark, name, meaning }: { mark?: ReactNode; name: string; meaning: string }) => (
  <div>
    <dt>{mark && <span className="ent-key-mark">{mark}</span>}{name}</dt>
    <dd>{meaning}</dd>
  </div>
)

const KEYS: [keys: string, what: string][] = [
  ['← →', 'The next or previous thing in the row'],
  ['↑ ↓', 'The row above or below, at the nearest time'],
  ['Home, End', 'The first or last thing in the row'],
  ['Enter', 'Open it'],
  ['Esc', 'Close it, and go back to where you were'],
]

export function FullKey() {
  return (
    <div className="ent-full-key">
      <p>The shape says what part someone plays, the tag says what happened, and the colour says which universe it is in.</p>
      <h3 className="cap">Parts played</h3>
      <dl>{(Object.keys(TYPE_NAMES) as AppearanceType[]).map((type) => <Words key={type} mark={<Shape type={type} />} name={TYPE_NAMES[type]} meaning={SHAPE_WORDS[type]} />)}
        <Words mark={<Shape type="told" />} name={TOLD_WORDS.name} meaning={TOLD_WORDS.meaning} />
        <Words mark={<Shape type={null} />} name="Hidden" meaning="The spoiler shield is hiding what this is." />
      </dl>
      <h3 className="cap">What happens</h3>
      <dl>{(Object.keys(EVENT_WORDS) as TagKind[]).map((kind) => <Words key={kind} mark={<TagMark kind={kind} />} name="" meaning={TAG_WORDS[kind].meaning} />)}</dl>
      <h3 className="cap">Who had it, or who was there</h3>
      <dl>{(Object.keys(SPAN_WORDS) as SpanLook[]).map((look) => <Words key={look} mark={<Swatch look={look} />} name={SPAN_WORDS[look].name} meaning={SPAN_WORDS[look].meaning} />)}</dl>
      <h3 className="cap">How it changed hands</h3>
      <dl>{(Object.keys(HANDOVER_WORDS) as TagKind[]).map((kind) => <Words key={kind} mark={<TagMark kind={kind} />} name="" meaning={TAG_WORDS[kind].meaning} />)}</dl>
      <h3 className="cap">Lines and columns</h3>
      <dl>{LINE_WORDS.map(([name, meaning]) => <Words key={name} name={name} meaning={meaning} />)}</dl>
      <h3 className="cap">Keyboard</h3>
      <dl>{KEYS.map(([name, meaning]) => <Words key={name} name={name} meaning={meaning} />)}</dl>
      <p className="muted">A tag is only drawn where a source says it happened.</p>
    </div>
  )
}
