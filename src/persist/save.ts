// Save format (plan Step 17): the versioned envelope `{ version: 1, savedAt, state }` as JSON text.
// Pure and I/O free: no storage, no clock (the UI passes `savedAt`), no value imports. The UI layer
// reads and writes localStorage under `SAVE_KEY`.
//
// `loadSave` never trusts its input and never throws. It checks the envelope, then every field of
// `GameState`: types, integer-ness where the sim assumes integers, enums, array lengths
// (`tiles.length === width * height`), that every building sits in bounds and owns exactly the
// tiles its footprint covers, that no tile points at a missing building, and the shape of every
// item, customer, rng stream and day stats. The parsed object is returned as is, so the key order
// (and with it `stateHash`) survives a round trip. Ids of items, dishes and buildings can only be
// checked for shape here (persist cannot see the content defs); the UI checks them against DEFS.
// The chain stage fields (GAME_DESIGN 8.1: `branches`, `chainProfit`, `chainWon`, `DayStats.branches`) are
// optional; each branch's blueprint goes through the same grid checks as the live state (`validateGrid`).

import type { GameState } from '../sim/types.ts'

export const SAVE_KEY = 'kitchen-line.save.v1'
/** The raw text of a save that failed to load is kept here so it is not lost. */
export const CORRUPT_KEY = 'kitchen-line.save.v1.corrupt'
export const SAVE_VERSION = 1

export type LoadResult = { ok: true; state: GameState; savedAt: string } | { ok: false; reason: string }

/** Largest grid side accepted; keeps `width * height` small for a hostile file. */
const MAX_SIDE = 64
/** Generous caps on array sizes so a hostile file cannot make the loader do unbounded work. */
const MAX_ITEMS_PER_BUILDING = 64
const MAX_LIST = 100000
/** Persist cannot import the game's branch limit (sim values); this only bounds a hostile file. */
const MAX_BRANCHES = 16
/** House rules in a run (the sim uses at most two); level bound as for perks in the meta. */
const MAX_RULES = 16
const MAX_RULE_LEVEL = 99
/** Same as HISTORY_DAYS in sim/constants.ts (persist imports no sim values). */
const MAX_HISTORY = 30
/** The dining room's size, door and waiter limit (content/dining.ts, sim/constants.ts; persist imports no values). */
const DINING_WIDTH = 6
const DINING_HEIGHT = 4
const DINING_DOOR = { x: 0, y: 1 }
const DINING_WAITER_MAX = 3
/** Same as REGULAR_MAX and REGULAR_MAX_HEARTS in sim/constants.ts (persist imports no sim values). */
const MAX_REGULARS = 5
const MAX_HEARTS = 5
/** Prestige tier bound (GAME_DESIGN 8.2): persist cannot see the defs, so this only bounds a hostile file. */
const MAX_PRESTIGE = 8

const KINDS = ['belt', 'pantry', 'splitter', 'merger', 'filter', 'chopper', 'fryer', 'stove', 'blender', 'oven', 'freezer', 'boiler', 'assembler', 'pass', 'bin']
const STATUSES = ['ok', 'idle', 'blocked', 'warming', 'noCash', 'noRecipe', 'paused']
const PHASES = ['build', 'service', 'summary', 'won']
const TIERS = ['stall', 'restaurant']
const REASONS = ['waitedLong', 'overpriced', 'notFirstChoice', 'noMatch', 'queueFull', 'gaveUp', 'great']
const STREAMS = ['arrivals', 'reviews']
/** N E S W, as in sim/grid.ts. */
const DX = [0, 1, 0, -1]
const DY = [-1, 0, 1, 0]

type Obj = Record<string, unknown>

/** Thrown inside the validator only; `loadSave` turns it into a reason string. */
export class Invalid extends Error {}

function bad(path: string, why: string): never {
  throw new Invalid(`${path}: ${why}`)
}

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function obj(v: unknown, path: string): Obj {
  if (!isObj(v)) bad(path, 'expected an object')
  return v
}

function arr(v: unknown, path: string, max = MAX_LIST): unknown[] {
  if (!Array.isArray(v)) bad(path, 'expected an array')
  if (v.length > max) bad(path, `too many entries (${v.length})`)
  return v
}

function int(v: unknown, path: string, min = 0): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v)) bad(path, 'expected an integer')
  if (v < min) bad(path, `expected an integer >= ${min}`)
  return v
}

function finite(v: unknown, path: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) bad(path, 'expected a finite number')
  return v
}

function str(v: unknown, path: string): string {
  if (typeof v !== 'string' || v.length === 0) bad(path, 'expected a non-empty string')
  return v
}

function bool(v: unknown, path: string): boolean {
  if (typeof v !== 'boolean') bad(path, 'expected true or false')
  return v
}

function oneOf(v: unknown, path: string, allowed: readonly string[]): string {
  if (typeof v !== 'string' || !allowed.includes(v)) bad(path, `expected one of ${allowed.join(', ')}`)
  return v
}

function strList(v: unknown, path: string): void {
  arr(v, path).forEach((x, i) => str(x, `${path}[${i}]`))
}

/** The run's house rules: a small map of perk id to level (persist cannot see the defs, so shape only). */
function ruleLevels(v: unknown, path: string): void {
  const o = obj(v, path)
  const ids = Object.keys(o)
  if (ids.length > MAX_RULES) bad(path, `too many rules (${ids.length})`)
  for (const id of ids) {
    if (id === '__proto__') bad(path, 'bad rule id')
    if (int(o[id], `${path}.${id}`, 1) > MAX_RULE_LEVEL) bad(`${path}.${id}`, `expected an integer <= ${MAX_RULE_LEVEL}`)
  }
}

function item(v: unknown, path: string): void {
  const o = obj(v, path)
  int(o.id, `${path}.id`, 1)
  str(o.type, `${path}.type`)
  int(o.bornTick, `${path}.bornTick`)
}

function maybeItem(v: unknown, path: string): void {
  if (v !== null) item(v, path)
}

function itemList(v: unknown, path: string): void {
  arr(v, path, MAX_ITEMS_PER_BUILDING).forEach((x, i) => item(x, `${path}[${i}]`))
}

function rngStream(v: unknown, path: string): void {
  const o = obj(v, path)
  for (const k of ['a', 'b', 'c', 'd']) {
    const n = int(o[k], `${path}.${k}`)
    if (n > 0xffffffff) bad(`${path}.${k}`, 'expected an unsigned 32-bit integer')
  }
  if (o.spare !== undefined) finite(o.spare, `${path}.spare`)
}

function review(v: unknown, path: string): void {
  const o = obj(v, path)
  int(o.stars, `${path}.stars`)
  if (typeof o.text !== 'string') bad(`${path}.text`, 'expected a string')
  if (o.dish !== null) str(o.dish, `${path}.dish`)
  oneOf(o.reason, `${path}.reason`, REASONS)
}

function hearts(v: unknown, path: string): void {
  if (int(v, path) > MAX_HEARTS) bad(path, `expected an integer from 0 to ${MAX_HEARTS}`)
}

/** A regular's identity: `id` is the day they joined. */
function regularId(o: Obj, path: string): void {
  int(o.id, `${path}.id`, 1)
  str(o.name, `${path}.name`)
  str(o.dish, `${path}.dish`)
}

/** The regulars (GAME_DESIGN 6.8): at most five, no id or dish twice. */
function regulars(v: unknown, path: string): void {
  const ids = new Set<unknown>()
  const dishes = new Set<unknown>()
  arr(v, path, MAX_REGULARS).forEach((r, i) => {
    const at = `${path}[${i}]`
    const o = obj(r, at)
    regularId(o, at)
    hearts(o.hearts, `${at}.hearts`)
    if (ids.has(o.id)) bad(`${at}.id`, `duplicates regular ${String(o.id)}`)
    if (dishes.has(o.dish)) bad(`${at}.dish`, `duplicates the favourite of another regular`)
    ids.add(o.id)
    dishes.add(o.dish)
  })
}

/** The regulars' part of a day's stats. */
function regularStats(o: Obj, path: string): void {
  if (o.fiveStar !== undefined) {
    for (const [id, n] of Object.entries(obj(o.fiveStar, `${path}.fiveStar`))) int(n, `${path}.fiveStar.${id}`)
  }
  if (o.regulars !== undefined) {
    arr(o.regulars, `${path}.regulars`, MAX_REGULARS).forEach((v, i) => {
      const at = `${path}.regulars[${i}]`
      const e = obj(v, at)
      regularId(e, at)
      oneOf(e.result, `${at}.result`, ['happy', 'unhappy', 'lost', 'home'])
      if (e.stars !== undefined && int(e.stars, `${at}.stars`, 1) > 5) bad(`${at}.stars`, 'expected 1 to 5')
      int(e.tip, `${at}.tip`)
      hearts(e.hearts, `${at}.hearts`)
    })
  }
  if (o.regularJoined !== undefined) regularId(obj(o.regularJoined, `${path}.regularJoined`), `${path}.regularJoined`)
  if (o.regularStreak !== undefined) int(o.regularStreak, `${path}.regularStreak`, 1)
}

function dayStats(v: unknown, path: string): void {
  const o = obj(v, path)
  int(o.day, `${path}.day`, 1)
  for (const k of [
    'sales',
    'ingredientCost',
    'spent',
    'customers',
    'served',
    'lostPatience',
    'lostNoMatch',
    'lostFull',
    'waitTicksTotal',
    'wasteSpoiled',
    'wasteBinned',
    'wasteDestroyed',
  ]) {
    int(o[k], `${path}.${k}`)
  }
  for (const [id, n] of Object.entries(obj(o.spoiledByItem, `${path}.spoiledByItem`))) {
    int(n, `${path}.spoiledByItem.${id}`)
  }
  // Saves from before the overnight cleanup have neither field: they mean 0 / none.
  if (o.wasteOvernight === undefined) o.wasteOvernight = 0
  int(o.wasteOvernight, `${path}.wasteOvernight`)
  if (o.overnightByItem === undefined) o.overnightByItem = {}
  for (const [id, n] of Object.entries(obj(o.overnightByItem, `${path}.overnightByItem`))) {
    int(n, `${path}.overnightByItem.${id}`)
  }
  // Only present once a customer could not pay for a backup dish.
  if (o.lostBackup !== undefined) int(o.lostBackup, `${path}.lostBackup`)
  // Only present once a dish has spoiled on a pass shelf.
  if (o.shelfByItem !== undefined) {
    for (const [id, n] of Object.entries(obj(o.shelfByItem, `${path}.shelfByItem`))) {
      int(n, `${path}.shelfByItem.${id}`)
    }
  }
  // Only present on restaurant days since the flagship pays rent (GAME_DESIGN 6.6).
  if (o.rent !== undefined) int(o.rent, `${path}.rent`)
  // Only present on days with waiters / with a tip (GAME_DESIGN 6.7).
  if (o.wages !== undefined) int(o.wages, `${path}.wages`)
  if (o.tips !== undefined) int(o.tips, `${path}.tips`)
  // Only present once a drink has sold (drinks pack).
  if (o.addOnsSold !== undefined) int(o.addOnsSold, `${path}.addOnsSold`)
  if (o.addOnRevenue !== undefined) int(o.addOnRevenue, `${path}.addOnRevenue`)
  for (const [id, d] of Object.entries(obj(o.byDish, `${path}.byDish`))) {
    const e = obj(d, `${path}.byDish.${id}`)
    for (const k of ['served', 'lost', 'sales']) int(e[k], `${path}.byDish.${id}.${k}`)
  }
  arr(o.reviews, `${path}.reviews`).forEach((r, i) => review(r, `${path}.reviews[${i}]`))
  regularStats(o, path)
  // Only present once branches exist (the chain stage): each branch's night, net after rent.
  if (o.branches !== undefined) {
    arr(o.branches, `${path}.branches`, MAX_BRANCHES).forEach((b, i) => {
      const e = obj(b, `${path}.branches[${i}]`)
      int(e.id, `${path}.branches[${i}].id`, 1)
      int(e.net, `${path}.branches[${i}].net`, Number.MIN_SAFE_INTEGER)
      int(e.rent, `${path}.branches[${i}].rent`)
      if (e.wage !== undefined) int(e.wage, `${path}.branches[${i}].wage`)
    })
  }
  if (o.critic !== undefined) {
    const c = obj(o.critic, `${path}.critic`)
    int(c.stars, `${path}.critic.stars`, 1)
    if (typeof c.served !== 'boolean') bad(`${path}.critic.served`, 'expected a boolean')
    if (c.dish !== null) str(c.dish, `${path}.critic.dish`)
  }
  // Only present on days with an accepted catering order (GAME_DESIGN 6.5).
  if (o.catering !== undefined) {
    const c = obj(o.catering, `${path}.catering`)
    str(c.dish, `${path}.catering.dish`)
    for (const k of ['qty', 'delivered', 'revenue']) int(c[k], `${path}.catering.${k}`)
    bool(c.done, `${path}.catering.done`)
    if (c.second !== undefined) {
      const s2 = obj(c.second, `${path}.catering.second`)
      str(s2.dish, `${path}.catering.second.dish`)
      for (const k of ['qty', 'delivered']) int(s2[k], `${path}.catering.second.${k}`)
    }
  }
}

function customer(v: unknown, path: string): void {
  const o = obj(v, path)
  int(o.id, `${path}.id`)
  int(o.arriveTick, `${path}.arriveTick`)
  strList(o.prefs, `${path}.prefs`)
  int(o.budget, `${path}.budget`)
  int(o.patience, `${path}.patience`)
  str(o.dish, `${path}.dish`)
  int(o.price, `${path}.price`)
  if (o.critic !== undefined && o.critic !== true) bad(`${path}.critic`, 'expected true')
  if (o.regular !== undefined) int(o.regular, `${path}.regular`, 1)
}

/** Validates one building; returns its footprint tiles (anchor first). */
function building(v: unknown, path: string, key: string, width: number, height: number): { x: number; y: number }[] {
  const o = obj(v, path)
  const id = int(o.id, `${path}.id`, 1)
  if (String(id) !== key) bad(`${path}.id`, `does not match its key ${key}`)
  const kind = oneOf(o.kind, `${path}.kind`, KINDS)
  const x = int(o.x, `${path}.x`)
  const y = int(o.y, `${path}.y`)
  const dir = int(o.dir, `${path}.dir`)
  if (dir > 3) bad(`${path}.dir`, 'expected 0 to 3')
  int(o.onlineAt, `${path}.onlineAt`)
  oneOf(o.status, `${path}.status`, STATUSES)
  switch (kind) {
    case 'belt': {
      bool(o.fast, `${path}.fast`)
      bool(o.stalled, `${path}.stalled`)
      const slots = arr(o.slots, `${path}.slots`)
      if (slots.length !== 2) bad(`${path}.slots`, 'expected 2 slots')
      slots.forEach((s, i) => maybeItem(s, `${path}.slots[${i}]`))
      break
    }
    case 'pantry':
      str(o.ingredient, `${path}.ingredient`)
      int(o.interval, `${path}.interval`, 1)
      int(o.cooldown, `${path}.cooldown`)
      // Saves from before the pause toggle have no `paused`: that means running.
      if (o.paused !== undefined) bool(o.paused, `${path}.paused`)
      break
    case 'splitter':
    case 'merger':
      maybeItem(o.buf, `${path}.buf`)
      int(o.rr, `${path}.rr`)
      break
    case 'filter':
      if (o.filterItem !== null) str(o.filterItem, `${path}.filterItem`)
      maybeItem(o.buf, `${path}.buf`)
      break
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove':
      // `pro` is only present on a pro fryer, stove or oven (the chopper, blender, freezer and boiler have none).
      if (o.pro !== undefined) {
        if (kind === 'chopper' || kind === 'blender' || kind === 'freezer' || kind === 'boiler') bad(`${path}.pro`, `a ${kind} has no pro variant`)
        bool(o.pro, `${path}.pro`)
      }
      itemList(o.input, `${path}.input`)
      maybeItem(o.output, `${path}.output`)
      int(o.progress, `${path}.progress`)
      break
    case 'assembler':
      if (o.pro !== undefined) bool(o.pro, `${path}.pro`)
      if (o.recipe !== null) str(o.recipe, `${path}.recipe`)
      for (const [id2, list] of Object.entries(obj(o.inputs, `${path}.inputs`))) itemList(list, `${path}.inputs.${id2}`)
      maybeItem(o.output, `${path}.output`)
      int(o.progress, `${path}.progress`)
      break
    case 'pass':
      itemList(o.shelf, `${path}.shelf`)
      int(o.delivered, `${path}.delivered`)
      break
    default:
      break
  }
  const tiles = [{ x, y }]
  if (kind === 'assembler') {
    const right = (dir + 1) % 4
    tiles.push({ x: x + DX[right], y: y + DY[right] })
  }
  for (const t of tiles) {
    if (t.x < 0 || t.y < 0 || t.x >= width || t.y >= height) bad(path, `covers a tile outside the ${width} x ${height} grid`)
  }
  return tiles
}

/**
 * Validates the grid part of `o` (the live state or a blueprint): width, height, the tile index and every
 * building with its footprint. Returns the highest building id (0 when there are none). `path` prefixes
 * every message, e.g. `state` or `state.branches[0].blueprint`.
 */
function validateGrid(o: Obj, path: string): number {
  const width = int(o.width, `${path}.width`, 1)
  const height = int(o.height, `${path}.height`, 1)
  if (width > MAX_SIDE || height > MAX_SIDE) bad(`${path}.width`, `grid is larger than ${MAX_SIDE} x ${MAX_SIDE}`)

  const tiles = arr(o.tiles, `${path}.tiles`)
  if (tiles.length !== width * height) {
    bad(`${path}.tiles`, `length ${tiles.length} does not match width * height (${width * height})`)
  }
  const buildings = obj(o.buildings, `${path}.buildings`)
  const expected = new Array<number | null>(width * height).fill(null)
  let maxId = 0
  for (const [key, b] of Object.entries(buildings)) {
    const bpath = `${path}.buildings.${key}`
    for (const t of building(b, bpath, key, width, height)) {
      const at = t.y * width + t.x
      if (expected[at] !== null) bad(bpath, `overlaps another building at (${t.x}, ${t.y})`)
      expected[at] = Number(key)
    }
    maxId = Math.max(maxId, Number(key))
  }
  tiles.forEach((t, i) => {
    if (t === null) {
      if (expected[i] !== null) bad(`${path}.tiles[${i}]`, `is empty but building ${expected[i]} covers it`)
      return
    }
    const id = int(t, `${path}.tiles[${i}]`, 1)
    if (buildings[String(id)] === undefined) bad(`${path}.tiles[${i}]`, `references missing building ${id}`)
    if (expected[i] !== id) bad(`${path}.tiles[${i}]`, `building ${id} does not cover this tile`)
  })
  return maxId
}

/** A branch's blueprint (GAME_DESIGN 8.1): the same grid checks as the live state, plus its menu and value. */
export function blueprint(v: unknown, path: string): void {
  const o = obj(v, path)
  validateGrid(o, path)
  int(o.expansion, `${path}.expansion`)
  strList(o.unlocked, `${path}.unlocked`)
  arr(o.menu, `${path}.menu`).forEach((m, i) => {
    const e = obj(m, `${path}.menu[${i}]`)
    str(e.dish, `${path}.menu[${i}].dish`)
    int(e.price, `${path}.menu[${i}].price`)
  })
  int(o.value, `${path}.value`)
}

/** One branch of the chain stage: ids are unique and counted up from 1. */
function branch(v: unknown, path: string, seen: Set<number>): void {
  const o = obj(v, path)
  const id = int(o.id, `${path}.id`, 1)
  if (seen.has(id)) bad(`${path}.id`, `duplicates branch ${id}`)
  seen.add(id)
  str(o.areaId, `${path}.areaId`)
  int(o.openedDay, `${path}.openedDay`, 1)
  int(o.blueprintDay, `${path}.blueprintDay`, 1)
  int(o.refits, `${path}.refits`)
  blueprint(o.blueprint, `${path}.blueprint`)
  const e = obj(o.expected, `${path}.expected`)
  int(e.profit, `${path}.expected.profit`, Number.MIN_SAFE_INTEGER)
  for (const k of ['sales', 'served', 'customers']) int(e[k], `${path}.expected.${k}`)
  // Manager and local menu (GAME_DESIGN 8.1): absent without them.
  if (o.manager !== undefined && o.manager !== true) bad(`${path}.manager`, 'expected true')
  if (o.local !== undefined) {
    const l = obj(o.local, `${path}.local`)
    strList(l.off, `${path}.local.off`)
    if (l.pricePercent !== 90 && l.pricePercent !== 100 && l.pricePercent !== 110) bad(`${path}.local.pricePercent`, 'expected 90, 100 or 110')
  }
}

/** The dining room (GAME_DESIGN 6.7): known pieces inside the room, one per tile, not on the door. */
function dining(v: unknown, path: string): void {
  const o = obj(v, path)
  const used = new Set<number>()
  arr(o.pieces, `${path}.pieces`, DINING_WIDTH * DINING_HEIGHT).forEach((p, i) => {
    const at = `${path}.pieces[${i}]`
    const e = obj(p, at)
    oneOf(e.piece, `${at}.piece`, ['table', 'plant'])
    const x = int(e.x, `${at}.x`)
    const y = int(e.y, `${at}.y`)
    if (x >= DINING_WIDTH || y >= DINING_HEIGHT) bad(at, 'is outside the dining room')
    if (x === DINING_DOOR.x && y === DINING_DOOR.y) bad(at, 'is on the door')
    if (used.has(y * DINING_WIDTH + x)) bad(at, `overlaps another piece at (${x}, ${y})`)
    used.add(y * DINING_WIDTH + x)
  })
  if (int(o.waiters, `${path}.waiters`) > DINING_WAITER_MAX) bad(`${path}.waiters`, `expected an integer from 0 to ${DINING_WAITER_MAX}`)
}

function validateState(v: unknown): GameState {
  const s = obj(v, 'state')
  if (s.version !== SAVE_VERSION) bad('state.version', `expected ${SAVE_VERSION}`)
  str(s.seed, 'state.seed')
  const rng = obj(s.rng, 'state.rng')
  for (const name of STREAMS) rngStream(rng[name], `state.rng.${name}`)
  int(s.tick, 'state.tick')
  int(s.day, 'state.day', 1)
  int(s.dayTick, 'state.dayTick')
  oneOf(s.phase, 'state.phase', PHASES)
  oneOf(s.tier, 'state.tier', TIERS)
  int(s.expansion, 'state.expansion')
  const maxId = validateGrid(s, 'state')
  const nextId = int(s.nextId, 'state.nextId', 1)
  if (nextId <= maxId) bad('state.nextId', 'is not above the highest building id')
  int(s.nextItemId, 'state.nextItemId', 1)
  int(s.money, 'state.money', Number.MIN_SAFE_INTEGER)
  strList(s.unlocked, 'state.unlocked')
  arr(s.menu, 'state.menu').forEach((m, i) => {
    const e = obj(m, `state.menu[${i}]`)
    str(e.dish, `state.menu[${i}].dish`)
    int(e.price, `state.menu[${i}].price`)
  })
  arr(s.waiting, 'state.waiting').forEach((c, i) => customer(c, `state.waiting[${i}]`))
  arr(s.ratings, 'state.ratings').forEach((r, i) => int(r, `state.ratings[${i}]`))
  finite(s.repAtDayStart, 'state.repAtDayStart')
  dayStats(s.today, 'state.today')
  if (s.lastDay !== null) dayStats(s.lastDay, 'state.lastDay')
  if (s.prevDay !== null) dayStats(s.prevDay, 'state.prevDay')
  // Absent in saves from before the day history.
  if (s.history !== undefined) {
    arr(s.history, 'state.history', MAX_HISTORY).forEach((h, i) => {
      const path = `state.history[${i}]`
      const e = obj(h, path)
      int(e.day, `${path}.day`, 1)
      int(e.profit, `${path}.profit`, Number.MIN_SAFE_INTEGER)
      int(e.served, `${path}.served`)
      int(e.customers, `${path}.customers`)
      finite(e.reputation, `${path}.reputation`)
    })
  }
  const totals = obj(s.totals, 'state.totals')
  int(totals.served, 'state.totals.served')
  int(totals.profit, 'state.totals.profit', Number.MIN_SAFE_INTEGER)
  int(totals.days, 'state.totals.days')
  strList(s.goalsDone, 'state.goalsDone')
  if (s.upgrades !== undefined) strList(s.upgrades, 'state.upgrades')
  if (s.tierDay !== undefined) int(s.tierDay, 'state.tierDay', 1)
  if (s.tierProfitStart !== undefined) int(s.tierProfitStart, 'state.tierProfitStart', Number.MIN_SAFE_INTEGER)
  bool(s.won, 'state.won')
  // Chain stage (GAME_DESIGN 8.1): all three are absent in saves from before it, and in games with no branches.
  if (s.branches !== undefined) {
    const seen = new Set<number>()
    arr(s.branches, 'state.branches', MAX_BRANCHES).forEach((b, i) => branch(b, `state.branches[${i}]`, seen))
  }
  if (s.stallKit !== undefined) blueprint(s.stallKit, 'state.stallKit')
  if (s.rules !== undefined) ruleLevels(s.rules, 'state.rules')
  if (s.prestige !== undefined && int(s.prestige, 'state.prestige') > MAX_PRESTIGE) bad('state.prestige', `expected an integer from 0 to ${MAX_PRESTIGE}`)
  if (s.writeUpDay !== undefined) int(s.writeUpDay, 'state.writeUpDay', 1)
  // Only present while an accepted catering order is open (GAME_DESIGN 6.5).
  if (s.catering !== undefined) {
    const c = obj(s.catering, 'state.catering')
    str(c.dish, 'state.catering.dish')
    int(c.day, 'state.catering.day', 1)
    for (const k of ['qty', 'delivered', 'dueTick', 'pay', 'bonus', 'revenue']) int(c[k], `state.catering.${k}`)
    oneOf(c.status, 'state.catering.status', ['open', 'done', 'missed'])
    if (c.second !== undefined) {
      const s2 = obj(c.second, 'state.catering.second')
      str(s2.dish, 'state.catering.second.dish')
      for (const k of ['qty', 'delivered', 'pay']) int(s2[k], `state.catering.second.${k}`)
    }
  }
  if (s.dining !== undefined) dining(s.dining, 'state.dining')
  if (s.regulars !== undefined) regulars(s.regulars, 'state.regulars')
  if (s.chainProfit !== undefined) int(s.chainProfit, 'state.chainProfit', Number.MIN_SAFE_INTEGER)
  if (s.chainWon !== undefined && s.chainWon !== true) bad('state.chainWon', 'expected true')
  arr(s.events, 'state.events').forEach((e, i) => {
    const o = obj(e, `state.events[${i}]`)
    str(o.type, `state.events[${i}].type`)
    int(o.tick, `state.events[${i}].tick`)
  })
  return s as unknown as GameState
}

/** The JSON text to store. `savedAt` is an ISO timestamp supplied by the caller. */
export function serializeSave(state: GameState, savedAt: string): string {
  return JSON.stringify({ version: SAVE_VERSION, savedAt, state })
}

/** Parse and validate saved text. Never throws; a failure carries a human-readable reason. */
export function loadSave(raw: string): LoadResult {
  try {
    if (typeof raw !== 'string') return { ok: false, reason: 'save is not text' }
    let parsed: unknown
    try {
      parsed = JSON.parse(raw)
    } catch {
      return { ok: false, reason: 'the save is not valid JSON (it may be cut off)' }
    }
    const env = obj(parsed, 'save')
    if (env.version !== SAVE_VERSION) return { ok: false, reason: `unsupported save version ${JSON.stringify(env.version) ?? 'missing'}` }
    if (typeof env.savedAt !== 'string') return { ok: false, reason: 'save.savedAt: expected a string' }
    return { ok: true, state: validateState(env.state), savedAt: env.savedAt }
  } catch (e) {
    return { ok: false, reason: e instanceof Invalid ? e.message : 'the save could not be read' }
  }
}
