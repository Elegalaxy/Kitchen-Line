// Per-station throughput for the Inspector (GAME_DESIGN section 10). The store feeds `observe`
// with every tick's state; nothing here is saved or read by the sim, so it changes no hash.
// Counts start over with each day's service. After a load (or new game) they only cover the
// ticks seen since then, and the note says from when.
//   - out: items bought (pantry), made (station, assembler) or dishes arrived (pass).
//   - Ticks by status after the tick: working (`ok`), blocked, waiting (everything else). The
//     pass has no working state of its own, so for it "working" means dishes are on the shelf.

import { buildingAt } from '../sim/grid.ts'
import type { BuildingKind, GameState } from '../sim/types.ts'
import { clockText } from './format.ts'

export type StationEntry = {
  day: number
  /** First service tick counted (0 = the whole day). */
  from: number
  out: number
  working: number
  blocked: number
  ticks: number
}

const TRACKED: readonly BuildingKind[] = ['pantry', 'chopper', 'blender', 'oven', 'freezer', 'boiler', 'fryer', 'stove', 'assembler', 'pass']

export function isTracked(kind: BuildingKind): boolean {
  return TRACKED.includes(kind)
}

export function createStationStats() {
  let entries = new Map<number, StationEntry>()
  let day: number | null = null
  let from = 0
  return {
    reset(): void {
      entries = new Map()
      day = null
    },
    /** Call once after every tick. */
    observe(state: Readonly<GameState>): void {
      if (state.day !== day) {
        entries = new Map()
        day = state.day
        from = Math.max(0, state.dayTick - 1)
      }
      const entry = (id: number): StationEntry => {
        let e = entries.get(id)
        if (e === undefined) {
          e = { day: state.day, from, out: 0, working: 0, blocked: 0, ticks: 0 }
          entries.set(id, e)
        }
        return e
      }
      for (const b of Object.values(state.buildings)) {
        if (!isTracked(b.kind)) continue
        const e = entry(b.id)
        e.ticks += 1
        if (b.kind === 'pass') {
          if (b.shelf.length > 0) e.working += 1
        } else if (b.status === 'ok') e.working += 1
        else if (b.status === 'blocked') e.blocked += 1
      }
      for (const ev of state.events) {
        if (ev.type !== 'emit' && ev.type !== 'stationDone' && ev.type !== 'assembled' && ev.type !== 'delivered') continue
        const id = buildingAt(state, ev.x, ev.y)
        if (id !== null) entry(id).out += 1
      }
    },
    get(id: number): StationEntry | null {
      const e = entries.get(id)
      return e === undefined ? null : { ...e }
    },
  }
}

const OUT_LABEL: Partial<Record<BuildingKind, string>> = { pantry: 'Items bought', pass: 'Dishes arrived' }

/** Title, key-value rows and note for the Inspector; the same rows with dashes before any tick. */
export function stationStatsRows(
  kind: BuildingKind,
  entry: StationEntry | null,
  today: number,
): { title: string; rows: { label: string; value: string }[]; note: string } {
  const pct = (n: number): number => (entry === null || entry.ticks === 0 ? 0 : Math.round((100 * n) / entry.ticks))
  const working = pct(entry?.working ?? 0)
  const blocked = Math.min(pct(entry?.blocked ?? 0), 100 - working)
  const show = (n: number): string => (entry === null ? '—' : `${n}%`)
  const out = { label: OUT_LABEL[kind] ?? 'Items made', value: entry === null ? '—' : String(entry.out) }
  const rows =
    kind === 'pass'
      ? [out, { label: 'Stocked', value: show(working) }, { label: 'Empty', value: show(100 - working) }]
      : [
          out,
          { label: 'Working', value: show(working) },
          { label: 'Blocked', value: show(blocked) },
          { label: 'Waiting', value: show(100 - working - blocked) },
        ]
  const title = entry === null || entry.day === today ? "Today's service" : `Last service (day ${entry.day})`
  const note =
    entry === null
      ? 'Counted while service runs.'
      : entry.from === 0
        ? 'Share of service time.'
        : `Share of service time, counted from ${clockText(entry.from)} (not saved).`
  return { title, rows, note }
}
