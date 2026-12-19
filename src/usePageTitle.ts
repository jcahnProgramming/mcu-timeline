import { useEffect } from 'react'

/** Names the browser tab. Null leaves just the site's name, as on the home page. */
export function usePageTitle(name: string | null) {
  useEffect(() => {
    document.title = name ? `${name} · MCU Timeline` : 'MCU Timeline'
  }, [name])
}
