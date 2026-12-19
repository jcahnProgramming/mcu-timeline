import { useSyncExternalStore } from 'react'

/** The same three sizes as layout.css. */
export type Screen = 'desktop' | 'tablet' | 'phone'

const phone = matchMedia('(max-width: 640px)')
const tablet = matchMedia('(max-width: 1023px)')
const subscribe = (onChange: () => void) => {
  phone.addEventListener('change', onChange)
  tablet.addEventListener('change', onChange)
  return () => {
    phone.removeEventListener('change', onChange)
    tablet.removeEventListener('change', onChange)
  }
}
export const useScreen = (): Screen =>
  useSyncExternalStore(subscribe, () => (phone.matches ? 'phone' : tablet.matches ? 'tablet' : 'desktop'))
