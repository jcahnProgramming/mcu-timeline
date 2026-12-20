// Recap videos. Nothing is asked of YouTube until someone presses play: no player, no thumbnail, no preconnect.
import { square } from '../size.ts'
import { useEffect, useRef, useState } from 'react'
import { formatDay } from '../data/formatDate.ts'
import type { Recap, Watchable } from '../data/queries.ts'
import { coveredBy, isHidden } from '../shield/shield.ts'
import { Reveal, RevealArea } from '../shield/Reveal.tsx'
import { useShield } from '../shield/ShieldProvider.tsx'
import { embedUrl, youtubeId } from './youtube.ts'
import './recaps.css'

function Player({ recap }: { recap: Recap }) {
  const frame = useRef<HTMLIFrameElement>(null)
  // The play button is gone, and focus with it.
  useEffect(() => {
    frame.current!.focus()
  }, [])
  return (
    <iframe
      ref={frame}
      className="recap-frame"
      src={embedUrl(youtubeId(recap.url)!)}
      title={recap.label}
      allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
      // YouTube refuses to play without knowing which site it is on. This sends the site's address, never the page's.
      referrerPolicy="strict-origin"
    />
  )
}

function Video({ recap, roomy, covers }: { recap: Recap; roomy: boolean; covers: Watchable[] }) {
  const [playing, setPlaying] = useState(false)
  const { label, channel, checkedOn, kind, ownerKind } = recap
  const episode = covers[0]?.episode
  const whole = !episode ? null : ownerKind === 'season' ? episode.seasonName : ownerKind === 'title' ? 'the series' : null
  return (
    <>
      <p className="recap-line">
        <span className={`recap-kind recap-${kind}`}>{kind} recap</span> <b>{label}</b>
      </p>
      <p className="recap-from">
        {channel} on YouTube, checked {formatDay(checkedOn)}.
        {whole && ` About ${whole} as a whole, not just the episodes entered here.`}
      </p>
      {playing ? (
        <Player recap={recap} />
      ) : (
        <button type="button" className={roomy ? 'recap-play recap-play-roomy ht' : 'recap-play'} onClick={() => setPlaying(true)}>
          <span className="recap-play-text">
            <svg width="28" height="28" style={square(28)} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            <span>
              <b>Play<span className="sr"> {label}</span></b>
              <span className="recap-promise">Nothing loads from YouTube until you press this</span>
            </span>
          </span>
        </button>
      )}
    </>
  )
}

/** `roomy` gives each one a full-size frame, for the title page. Elsewhere it is a button until it plays. */
export function RecapList({ recaps, watchables, roomy = false }: { recaps: Recap[]; watchables: Watchable[]; roomy?: boolean }) {
  const { shield } = useShield()
  if (recaps.length === 0) return <p className="recap-none">No recap added yet</p>
  return (
    <ul className="recaps">
      {recaps.map((recap) => {
        const ids = coveredBy(recap, watchables)
        const covers = watchables.filter(({ id }) => ids.includes(id))
        const { titleName = '', episode } = covers[0] ?? {}
        return (
          <li key={recap.id}>
            <RevealArea>
              {isHidden(shield, recap.id, ids) ? (
                <Reveal id={recap.id} what="Recap" of={recap.ownerKind === 'title' ? titleName : `${titleName} ${episode!.seasonName}`} />
              ) : (
                <Video recap={recap} roomy={roomy} covers={covers} />
              )}
            </RevealArea>
          </li>
        )
      })}
    </ul>
  )
}
