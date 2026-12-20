/** The video a YouTube link is for, however the link is written. Null when it isn't a link to one video. */
export function youtubeId(url: string): string | null {
  if (!URL.canParse(url)) return null
  const { hostname, pathname, searchParams } = new URL(url)
  const id =
    hostname === 'youtu.be' ? pathname.slice(1)
    : hostname !== 'www.youtube.com' && hostname !== 'www.youtube-nocookie.com' ? null
    : pathname === '/watch' ? searchParams.get('v')
    : /^\/embed\/([^/]+)$/.exec(pathname)?.[1]
  return id && /^[\w-]{11}$/.test(id) ? id : null
}

/** YouTube's player, from the host that sets no cookies until it plays. Only ever loaded once someone presses play. */
export const embedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1`
