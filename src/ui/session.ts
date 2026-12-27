// The app's game session (plan Step 17): the store plus its save handling.
// - Normal start: load the stored save if there is one and resume PAUSED at the same tick and
//   phase; otherwise a fresh game. A save that fails to load is kept under the .corrupt key and
//   `notice` carries the reason; nothing is autosaved until the player picks "Start new game".
// - Dev params (`?layout=` / `?cheat=` / `?prestige=`, dev builds only): the session is throwaway. The stored
//   save is neither loaded nor overwritten, so a dev URL can never destroy real progress.
// - Autosave and the page-hide saves run only when the session is allowed to save.
// - Away pay (GAME_DESIGN 4): after a successful load, and when a hidden tab comes back, `creditAway`
//   pays the whole shifts since the last save / since hiding, saves at once (so a reload cannot pay
//   twice) and leaves an `awayReport` for the welcome-back dialog. Never with a bad save or dev params.

import { DEFS } from '../content/index.ts'
import { awayPay, awayShifts } from '../sim/away.ts'
import { buyPerk, canFranchise, chooseKit, chooseRules, createRun, emptyMeta, recordFranchise } from '../sim/franchise.ts'
import { choosePlayTier, rankUp, tierDef } from '../sim/prestige.ts'
import type { Defs, GameState, MetaState } from '../sim/types.ts'
import { applyCheat, createStore, newGameState } from './store.ts'
import type { GameStore } from './store.ts'
import { debugLog } from './debug.ts'
import { clearSavedGame, createAutosaver, getBrowserStorage, readSavedGame, writeSavedGame } from './persistence.ts'
import type { Autosaver, StorageLike } from './persistence.ts'
import { readMeta, writeMeta } from './metaPersistence.ts'

/**
 * Dev cheat `library` (with any layout): the Chain built end screen plus a meta that already holds two
 * saved kitchens (runs 1 and 2, slot 3 free) and 40 points, to check the blueprint library UI.
 */
function devLibrary(defs: Defs, start: GameState): { state: GameState; meta: MetaState } {
  const state = applyCheat(defs, start, 'chainwon')
  const kit = state.stallKit
  if (kit === undefined) return { state, meta: emptyMeta() }
  const second = { ...structuredClone(kit), menu: kit.menu.slice(0, 1) }
  return { state, meta: { ...emptyMeta(), runsCompleted: 2, points: 40, library: [{ run: 1, kit }, { run: 2, kit: second }, null] } }
}

/** Dev param `?prestige=N`: a whole number 0..3 (the content has tiers 1..3), else null (ignored). */
export function parseDevPrestige(raw: string | null, defs: Defs): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null
  const n = Number(raw)
  const top = Math.max(0, ...(defs.prestige ?? []).map((t) => t.tier))
  return n <= top ? n : null
}

/**
 * Dev param `?prestige=N`: the start state and meta of a run played at tier N, as a real rank-up leaves them
 * (`meta.prestige` and `state.prestige` agree; rule slots, branch limit and rent scale from the tier). The meta
 * also holds one finished run per tier up to N and the points for the next tier, so the Franchise modal's
 * "Rank up" is enabled (use with `?cheat=chainwon`). Tier 0 changes nothing.
 */
export function applyDevPrestige(defs: Defs, state: GameState, meta: MetaState, tier: number): { state: GameState; meta: MetaState } {
  if (tier <= 0) return { state, meta }
  const next = structuredClone(state)
  next.prestige = tier
  const history = Array.from({ length: tier + 1 }, (_, i) => ({
    run: i + 1,
    seed: `kitchen-line-run${i + 1}`,
    days: 20,
    profit: 500000,
    chainProfit: 500000,
    points: 100,
    ...(i > 0 ? { prestige: i } : {}),
  }))
  const nextCost = tierDef(defs, tier + 1)?.cost ?? 0
  return { state: next, meta: { ...meta, prestige: tier, runsCompleted: history.length, points: nextCost, history } }
}

/** What one away payment was (the welcome-back dialog). */
export type AwayReport = {
  /** Real time away in milliseconds. */
  ms: number
  shifts: number
  flagship: number
  branches: number
  total: number
  /** Branches were open, so the dialog shows their row. */
  hasBranches: boolean
}

export type GameSession = {
  store: GameStore
  /** The last away payment not yet seen, or null. */
  readonly awayReport: AwayReport | null
  /** Pay the away shifts since `sinceMs` (epoch ms) and save; null when nothing was paid. */
  creditAway(sinceMs: number): AwayReport | null
  /** Forget `awayReport` (the player saw it). */
  clearAway(): void
  /** Called whenever `awayReport` changes; returns a remover. */
  onAway(listener: () => void): () => void
  /** Why the stored save could not be loaded, or null. The player must start a new game to go on. */
  notice: string | null
  /** True when saving is switched off for this session (dev params). */
  ephemeral: boolean
  /** Franchise progress (GAME_DESIGN 8.2). Empty until the first franchise-out. */
  readonly meta: MetaState
  /** Why the stored franchise progress could not be loaded (it was kept under the .corrupt key), or null. */
  readonly metaNotice: string | null
  /**
   * Replace the game with a fresh run of the current number (perks and recipe book kept) and
   * overwrite the save. Also clears `notice`.
   */
  newGame(): void
  /**
   * Sell the chain: book the points, buy `perkIds` (one id per level, in order), write the meta FIRST,
   * then start run N+1 and write the save. Refused (nothing changes, nothing is written) when the chain
   * is not built, the run is already franchised, or a perk cannot be bought.
   * `kit` is the blueprint library choice: `saveSlot` takes this run's kitchen (null or absent: not saved),
   * `useSlot` starts the next run (null: none; absent: the most recently saved). `activeRules` are the house
   * rules on in the next run (absent: the first owned ones). `rankUp` buys the next prestige tier first (GAME_DESIGN 8.2).
   * `playTier` is the tier the next run is played at, 0 to the tier reached (absent: the stored choice, else the tier reached).
   */
  franchiseOut(
    perkIds: string[],
    kit?: { saveSlot?: number | null; useSlot?: number | null; activeRules?: string[]; rankUp?: boolean; playTier?: number },
  ): { ok: true } | { ok: false; reason: string }
}

export type SessionOptions = {
  storage: StorageLike | null
  /** Dev-only start (`?layout=` / `?cheat=`); when set the session neither loads nor saves. */
  dev: { layout: string | null; cheat: string | null; prestige?: number | null } | null
  now?: () => string
  /** Installs page-hide handlers (and the return from hiding); returns a remover. Defaults to window events. */
  attachPage?: (saveNow: () => void, onReturn: () => void) => () => void
}

/** Save when the page is hidden or going away (tab switch, close, mobile app switch); `onReturn` when it shows again. */
export function attachPageSaves(saveNow: () => void, onReturn?: () => void): () => void {
  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') saveNow()
    else onReturn?.()
  }
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('pagehide', saveNow)
  return () => {
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', saveNow)
  }
}

export function createSession(defs: Defs, options: SessionOptions): GameSession {
  const now = options.now ?? ((): string => new Date().toISOString())
  const { storage, dev } = options
  const ephemeral = dev !== null
  let notice: string | null = null
  let store: GameStore
  /** `savedAt` of the save that was loaded, or null when the game did not come from one. */
  let loadedAt: string | null = null
  // A dev session keeps its meta in memory only: it is never read from or written to storage.
  const metaRead = ephemeral ? { meta: emptyMeta(), notice: null } : readMeta(storage, defs)
  let meta = metaRead.meta

  if (dev !== null) {
    const start = newGameState(defs, dev.layout)
    if (dev.cheat === 'library') {
      const lib = devLibrary(defs, start)
      meta = lib.meta
      store = createStore(defs, lib.state)
    } else store = createStore(defs, dev.cheat === null ? start : applyCheat(defs, start, dev.cheat))
    if (dev.prestige != null) {
      const out = applyDevPrestige(defs, store.getState(), meta, dev.prestige)
      meta = out.meta
      store.replaceState(out.state, 1)
    }
    debugLog('[save]', 'dev params present: not loading or saving')
  } else {
    const outcome = readSavedGame(storage, defs)
    if (outcome.kind === 'loaded') {
      store = createStore(defs, outcome.state)
      store.setSpeed(0) // resume paused
      loadedAt = outcome.savedAt
    } else {
      store = createStore(defs, newGameState(defs, null))
      if (outcome.kind === 'error') notice = outcome.reason
    }
  }

  let saver: Autosaver | null = null
  let hiddenAt: number | null = null
  let awayReport: AwayReport | null = null
  const awayListeners = new Set<() => void>()
  const setAway = (next: AwayReport | null): void => {
    if (next === awayReport) return
    awayReport = next
    for (const l of [...awayListeners]) l()
  }
  const creditAway = (sinceMs: number): AwayReport | null => {
    if (notice !== null || ephemeral) return null
    const ms = Date.parse(now()) - sinceMs
    const shifts = awayShifts(ms)
    const state = store.getState()
    const pay = awayPay(state, shifts)
    if (pay.total <= 0 || !store.dispatch({ type: 'collectAway', shifts }).ok) return null
    saver?.saveNow()
    const report: AwayReport = { ms, ...pay, hasBranches: (state.branches?.length ?? 0) > 0 }
    debugLog('[save]', `away pay shifts=${shifts} cents=${pay.total}`)
    setAway(report)
    return report
  }
  const startSaving = (): void => {
    if (saver !== null || ephemeral) return
    saver = createAutosaver(store, {
      storage,
      now,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    })
    const attach = options.attachPage ?? attachPageSaves
    attach(
      () => {
        hiddenAt = Date.parse(now())
        if (notice === null) saver?.saveNow()
      },
      () => {
        const since = hiddenAt
        hiddenAt = null
        if (since !== null) creditAway(since)
      },
    )
  }
  if (notice === null) startSaving()
  if (loadedAt !== null) creditAway(Date.parse(loadedAt))

  const session: GameSession = {
    store,
    get notice() {
      return notice
    },
    ephemeral,
    get awayReport() {
      return awayReport
    },
    creditAway,
    clearAway: () => setAway(null),
    onAway(listener) {
      awayListeners.add(listener)
      return () => awayListeners.delete(listener)
    },
    get meta() {
      return meta
    },
    metaNotice: metaRead.notice,
    newGame() {
      notice = null
      setAway(null)
      clearSavedGame(storage)
      store.replaceState(createRun(defs, undefined, meta), 1)
      startSaving()
      if (!ephemeral) writeSavedGame(storage, store.getState(), now())
      debugLog('[save]', `new game started (run ${meta.runsCompleted + 1})`)
    },
    franchiseOut(perkIds, kit = {}) {
      const state = store.getState()
      if (!canFranchise(state)) return { ok: false, reason: 'The chain is not built yet.' }
      const booked = recordFranchise(meta, state, defs, { saveSlot: kit.saveSlot ?? null })
      if (!booked.ok) return { ok: false, reason: booked.reason }
      let next = booked.meta
      if (kit.rankUp === true) {
        const up = rankUp(next, defs)
        if (!up.ok) return { ok: false, reason: up.reason }
        next = up.meta
      }
      for (const id of perkIds) {
        const bought = buyPerk(next, defs, id)
        if (!bought.ok) return { ok: false, reason: bought.reason }
        next = bought.meta
      }
      const chosen = chooseKit(next, kit.useSlot)
      if (!chosen.ok) return { ok: false, reason: chosen.reason }
      next = chosen.meta
      // The tier the run is played at (GAME_DESIGN 8.2, Play tier), before the rules: their slots follow it.
      if (kit.playTier !== undefined) {
        const played = choosePlayTier(next, kit.playTier)
        if (!played.ok) return { ok: false, reason: played.reason }
        next = played.meta
      }
      const rules = chooseRules(next, defs, kit.activeRules)
      if (!rules.ok) return { ok: false, reason: rules.reason }
      next = rules.meta
      if (!ephemeral && storage !== null && !writeMeta(storage, next, now())) {
        return { ok: false, reason: 'The franchise progress could not be saved, so the chain was kept.' }
      }
      meta = next
      notice = null
      setAway(null)
      store.replaceState(createRun(defs, undefined, meta), 1)
      startSaving()
      if (!ephemeral) writeSavedGame(storage, store.getState(), now())
      debugLog('[save]', `franchised out: now run ${meta.runsCompleted + 1}, points ${meta.points}`)
      return { ok: true }
    },
  }
  return session
}

let singleton: GameSession | null = null

/** The app's session. `?layout=<name>`, `?cheat=<name>` and `?prestige=<0-3>` are honoured in dev builds only. */
export function getGameSession(): GameSession {
  if (singleton === null) {
    const params = import.meta.env.DEV ? new URLSearchParams(window.location.search) : null
    const layout = params?.get('layout') ?? null
    const cheat = params?.get('cheat') ?? null
    const prestige = parseDevPrestige(params?.get('prestige') ?? null, DEFS)
    singleton = createSession(DEFS, {
      storage: getBrowserStorage(),
      dev: layout === null && cheat === null && prestige === null ? null : { layout, cheat, prestige },
    })
  }
  return singleton
}
