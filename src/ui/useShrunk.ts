// Whether the notice named by `key` shows its short form. It shrinks by itself after a while;
// once the player toggles it, their choice stays until the key changes. A new key starts full.
// Wall-clock time: it runs while the game is paused too.

import { useEffect, useState } from 'react'

export const CUE_SHRINK_MS = 6000

export function useShrunk(key: string | null): { shrunk: boolean; toggle: () => void } {
  const [choice, setChoice] = useState<{ key: string; shrunk: boolean } | null>(null)
  useEffect(() => {
    if (key === null) return
    const timer = setTimeout(() => setChoice((c) => (c?.key === key ? c : { key, shrunk: true })), CUE_SHRINK_MS)
    return () => clearTimeout(timer)
  }, [key])
  const shrunk = key !== null && choice?.key === key && choice.shrunk
  return {
    shrunk,
    toggle: () => {
      if (key !== null) setChoice({ key, shrunk: !shrunk })
    },
  }
}
