// Small choices remembered on the device. The theme keeps its own copy of this idea, because index.html repeats it.
import { useState } from 'react'

const PREFIX = 'mcu-timeline:'

function read<T extends string>(key: string, allowed: readonly T[]): T {
  try {
    const saved = localStorage.getItem(PREFIX + key)
    return allowed.find((value) => value === saved) ?? allowed[0]!
  } catch {
    return allowed[0]!
  }
}

/** Like useState, but remembered. The first allowed value is the default. If storage is off, it lasts until the page closes. */
export function useStored<T extends string>(key: string, allowed: readonly T[]): [T, (value: T) => void] {
  const [value, setValue] = useState(() => read(key, allowed))
  const choose = (next: T) => {
    setValue(next)
    try {
      localStorage.setItem(PREFIX + key, next)
    } catch {
      // Private mode, or storage turned off.
    }
  }
  return [value, choose]
}
