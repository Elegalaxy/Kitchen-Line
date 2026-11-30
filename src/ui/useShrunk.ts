// True once the notice named by `key` has been showing for a while, so it can shrink to a short
// form. A new key starts full again. Wall-clock time: it runs while the game is paused too.

import { useEffect, useState } from 'react'

export const CUE_SHRINK_MS = 6000

export function useShrunk(key: string | null): boolean {
  const [shrunk, setShrunk] = useState<string | null>(null)
  useEffect(() => {
    if (key === null) return
    const timer = setTimeout(() => setShrunk(key), CUE_SHRINK_MS)
    return () => clearTimeout(timer)
  }, [key])
  return key !== null && shrunk === key
}
