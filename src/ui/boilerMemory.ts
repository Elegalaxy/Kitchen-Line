// The boiler's counts for the service just ended, kept in the browser so the second-boiler hint is
// still there after a reload of the summary. Station counts are not part of the save; this is one
// entry, matched by the run's seed, the tick the day ended on and the boiler. Pure apart from the
// storage passed in.

import type { StorageLike } from './persistence.ts'
import type { StationEntry } from './stationStats.ts'

export const BOILER_KEY = 'kitchen-line.boiler.v1'

export type BoilerRef = { seed: string; tick: number; id: number }

export function writeBoilerEntry(storage: StorageLike | null, ref: BoilerRef, entry: StationEntry): void {
  if (storage === null) return
  try {
    storage.setItem(BOILER_KEY, JSON.stringify({ ...ref, entry }))
  } catch {
    // Storage can be missing or full. The hint is then lost on reload, nothing else.
  }
}

/** The stored counts for this boiler and day, or null when there are none or they are unreadable. */
export function readBoilerEntry(storage: StorageLike | null, ref: BoilerRef): StationEntry | null {
  if (storage === null) return null
  try {
    const raw: unknown = JSON.parse(storage.getItem(BOILER_KEY) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return null
    const { seed, tick, id, entry } = raw as Partial<BoilerRef> & { entry?: Partial<StationEntry> }
    if (seed !== ref.seed || tick !== ref.tick || id !== ref.id || typeof entry !== 'object' || entry === null) return null
    const { day, from, out, working, blocked, ticks } = entry
    if (![day, from, out, working, blocked, ticks].every((n) => typeof n === 'number' && Number.isFinite(n))) return null
    return entry as StationEntry
  } catch {
    return null
  }
}
