// applyCommand(state, defs, cmd) -> { state, result }.
// Commands are untrusted. The input state is never mutated: a valid command works on one
// structuredClone; a rejected command returns the ORIGINAL state object untouched and a
// `commandRejected` event inside the result (not in state.events, so the state hash is
// unchanged). Handled now: place, remove, rotate, configure (only `paused` works in any phase), setPantriesPaused (any phase), setMenu, setPrice, unlockRecipe,
// openService, dismissSummary, tutorialHelp, collectAway (any phase, away.ts), setCatering (build phase, catering.ts),
// placeDining, removeDining and setWaiters (build phase, restaurant tier, dining.ts). Money is integer cents:
// placing charges the cost, removing refunds 100% and counts the items inside as
// destroyed waste. A building placed during service warms up for WARMUP_TICKS (belts
// do not). setMenu, setPrice and unlockRecipe work in the build phase only ('Menu is locked
// during service' during service, 'wrong phase' in summary / won). upgradeTier, buyExpansion
// (Step 16), buyUpgrade (restaurant upgrades), openBranch, refitBranch, retestBranch, closeBranch, setManager and setBranchMenu (chain stage, branches.ts) are build phase only too; dismissSummary also leaves the `won` end screen
// ("Keep playing"). After every accepted command the goals are re-checked (goals.ts).

import { BRANCH_MENU_FEE, BRANCH_RETEST_FEE, AWAY_SHIFT_CAP, DESSERT_MENU_CAP, DRINK_MENU_CAP, MENU_CAP, SIDE_MENU_CAP, START_INGREDIENT, TIER_RANK, TUTORIAL_HELP_CAP, UPGRADE_COST, WAITER_MAX, WARMUP_TICKS } from './constants.ts'
import { awayPay } from './away.ts'
import { setCatering } from './catering.ts'
import { placeDiningProblem } from './dining.ts'
import { reputationOf } from './customers.ts'
import { emptyDayStats, newBuilding } from './game.ts'
import { expansionProblem, nextExpansion, updateGoals, upgradeProblem } from './goals.ts'
import {
  buildingAt,
  canPlace,
  configReason,
  countKind,
  footprint,
  inBounds,
  placeCost,
  tileIndex,
} from './grid.ts'
import type { PlaceCommand } from './grid.ts'
import { blueprintOf, branchBlueprintOf } from './blueprint.ts'
import {
  branchById,
  closeProblem,
  closeRefund,
  nextArea,
  nextBranchId,
  openBranchCost,
  openBranchProblem,
  profitable,
  refitCost,
  refitProblem,
  retestProblem,
  testBranch,
  branchMenuProblem,
  managerProblem,
  prunedLocal,
  wageOf,
} from './branches.ts'
import { refundOf } from './economy.ts'
import { addOnGroup, priceProblem } from './menu.ts'
import type { AddOnGroup } from './menu.ts'
import { scaledRent } from './prestige.ts'
import { buyUpgradeProblem } from './upgrades.ts'
import type {
  Blueprint,
  Branch,
  BranchLocal,
  SimEvent,
  Building,
  Command,
  CommandResult,
  ConfigFields,
  PlaceConfig,
  Defs,
  Dining,
  Dir,
  GameState,
  RejectReason,
} from './types.ts'

export { refundOf } from './economy.ts'

export type ApplyOutcome = { state: GameState; result: CommandResult }

function reject(state: GameState, cmd: unknown, reason: RejectReason): ApplyOutcome {
  const command =
    typeof cmd === 'object' && cmd !== null && typeof (cmd as { type?: unknown }).type === 'string'
      ? (cmd as { type: string }).type
      : 'unknown'
  return {
    state,
    result: { ok: false, reason, event: { type: 'commandRejected', tick: state.tick, command, reason } },
  }
}

/** Number of items held inside a building (they are destroyed when it is removed). */
export function countItems(b: Building): number {
  switch (b.kind) {
    case 'belt':
      return b.slots.filter((s) => s !== null).length
    case 'splitter':
    case 'merger':
    case 'filter':
      return b.buf === null ? 0 : 1
    case 'chopper':
    case 'blender':
    case 'oven':
    case 'freezer':
    case 'boiler':
    case 'fryer':
    case 'stove':
      return b.input.length + (b.output === null ? 0 : 1)
    case 'assembler':
      return Object.values(b.inputs).reduce((n, list) => n + list.length, 0) + (b.output === null ? 0 : 1)
    case 'pass':
      return b.shelf.length
    case 'pantry':
    case 'bin':
      return 0
  }
}

/** Why `b` cannot be sold right now (only the last pass), or null. The UI reuses this rule. */
export function removeBlocked(state: GameState, b: Building): RejectReason | null {
  return b.kind === 'pass' && countKind(state, 'pass') <= 1 ? 'pass cannot be removed' : null
}

function clearTiles(state: GameState, b: Building): void {
  for (let i = 0; i < state.tiles.length; i += 1) {
    if (state.tiles[i] === b.id) state.tiles[i] = null
  }
}

function place(state: GameState, defs: Defs, cmd: PlaceCommand): ApplyOutcome {
  const why = canPlace(state, defs, cmd)
  if (why !== null) return reject(state, cmd, why)
  const next = structuredClone(state)
  const cost = placeCost(defs, cmd)
  const warm = next.phase === 'service' && cmd.kind !== 'belt'
  const b = newBuilding(
    cmd.kind,
    next.nextId,
    cmd.x,
    cmd.y,
    cmd.dir,
    warm ? next.tick + WARMUP_TICKS : next.tick,
    { ingredient: cmd.config?.ingredient ?? START_INGREDIENT },
  )
  next.nextId += 1
  if (warm) b.status = 'warming'
  applyConfig(b, cmd.config)
  next.buildings[b.id] = b
  for (const t of footprint(b.kind, b.x, b.y, b.dir)) next.tiles[tileIndex(next, t.x, t.y)] = b.id
  next.money -= cost
  next.events.push({ type: 'built', tick: next.tick, kind: b.kind, x: b.x, y: b.y, cost })
  return { state: next, result: { ok: true } }
}

/**
 * Pause or resume a pantry. The status follows at once (time may be frozen in the build phase,
 * so the next tick cannot be relied on to refresh it); the flag is only present while paused.
 */
function setPaused(b: Building, paused: boolean): void {
  if (b.kind !== 'pantry') return
  if (paused) {
    b.paused = true
    if (b.status !== 'warming') b.status = 'paused'
  } else {
    delete b.paused
    if (b.status === 'paused') b.status = 'idle'
  }
}

/** Apply already-validated config fields to a (cloned) building. Returns destroyed item count. */
function applyConfig(b: Building, config: PlaceConfig | undefined): number {
  if (config === undefined) return 0
  let destroyed = 0
  if (b.kind === 'belt' && config.fast === true) b.fast = true
  if ((b.kind === 'fryer' || b.kind === 'stove' || b.kind === 'oven' || b.kind === 'assembler') && config.pro === true) b.pro = true
  if (b.kind === 'pantry') {
    if (config.ingredient !== undefined) b.ingredient = config.ingredient
    if (config.interval !== undefined) b.interval = config.interval
    if (config.paused !== undefined) setPaused(b, config.paused)
  }
  if (b.kind === 'filter' && config.filterItem !== undefined) {
    destroyed += b.buf === null ? 0 : 1
    b.filterItem = config.filterItem
    b.buf = null
  }
  if (b.kind === 'assembler' && config.recipe !== undefined) {
    if (config.recipe !== b.recipe) {
      destroyed += countItems(b)
      b.inputs = {}
      b.output = null
      b.progress = 0
    }
    b.recipe = config.recipe
  }
  return destroyed
}

function remove(state: GameState, defs: Defs, x: number, y: number): ApplyOutcome {
  if (state.phase !== 'build' && state.phase !== 'service') return reject(state, { type: 'remove' }, 'wrong phase')
  if (!Number.isInteger(x) || !Number.isInteger(y)) return reject(state, { type: 'remove' }, 'invalid command')
  const id = buildingAt(state, x, y)
  const found = id === null ? undefined : state.buildings[id]
  if (found === undefined) return reject(state, { type: 'remove' }, 'nothing there')
  const blocked = removeBlocked(state, found)
  if (blocked !== null) return reject(state, { type: 'remove' }, blocked)
  const next = structuredClone(state)
  const b = next.buildings[found.id]
  const refund = refundOf(defs, b)
  const destroyed = countItems(b)
  clearTiles(next, b)
  delete next.buildings[b.id]
  next.money += refund
  next.today.wasteDestroyed += destroyed
  next.events.push({ type: 'removed', tick: next.tick, kind: b.kind, x: b.x, y: b.y, refund, destroyed })
  return { state: next, result: { ok: true } }
}

function rotate(state: GameState, x: number, y: number): ApplyOutcome {
  const cmd = { type: 'rotate' }
  if (state.phase !== 'build' && state.phase !== 'service') return reject(state, cmd, 'wrong phase')
  if (!Number.isInteger(x) || !Number.isInteger(y)) return reject(state, cmd, 'invalid command')
  const id = buildingAt(state, x, y)
  const found = id === null ? undefined : state.buildings[id]
  if (found === undefined) return reject(state, cmd, 'nothing there')
  const dir = ((found.dir + 1) % 4) as Dir
  const tiles = footprint(found.kind, found.x, found.y, dir)
  for (const t of tiles) {
    if (!inBounds(state, t.x, t.y)) return reject(state, cmd, 'out of bounds')
  }
  for (const t of tiles) {
    const occupant = state.tiles[tileIndex(state, t.x, t.y)]
    if (occupant !== null && occupant !== found.id) return reject(state, cmd, 'occupied')
  }
  const next = structuredClone(state)
  const b = next.buildings[found.id]
  clearTiles(next, b)
  b.dir = dir
  for (const t of tiles) next.tiles[tileIndex(next, t.x, t.y)] = b.id
  return { state: next, result: { ok: true } }
}

function configure(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'configure' }>): ApplyOutcome {
  // Pausing a pantry works in every phase; every other setting is build / service only.
  const onlyPause =
    cmd.paused !== undefined &&
    cmd.ingredient === undefined &&
    cmd.interval === undefined &&
    cmd.filterItem === undefined &&
    cmd.recipe === undefined
  if (!onlyPause && state.phase !== 'build' && state.phase !== 'service') return reject(state, cmd, 'wrong phase')
  if (!Number.isInteger(cmd.x) || !Number.isInteger(cmd.y)) return reject(state, cmd, 'invalid command')
  const id = buildingAt(state, cmd.x, cmd.y)
  const found = id === null ? undefined : state.buildings[id]
  if (found === undefined) return reject(state, cmd, 'nothing there')
  const config: ConfigFields = {
    ingredient: cmd.ingredient,
    interval: cmd.interval,
    filterItem: cmd.filterItem,
    recipe: cmd.recipe,
    paused: cmd.paused,
  }
  const clean = Object.fromEntries(Object.entries(config).filter(([, v]) => v !== undefined)) as ConfigFields
  if (Object.keys(clean).length === 0) return reject(state, cmd, 'invalid config')
  const why = configReason(found.kind, clean, state, defs)
  if (why !== null) return reject(state, cmd, why)
  const next = structuredClone(state)
  next.today.wasteDestroyed += applyConfig(next.buildings[found.id], clean)
  return { state: next, result: { ok: true } }
}

/**
 * Pause or resume every pantry (any phase). Rejected with 'invalid command' for a non-boolean
 * and 'nothing there' when there is no pantry. Pantries already in the wanted state are untouched.
 */
function setPantriesPaused(state: GameState, cmd: Extract<Command, { type: 'setPantriesPaused' }>): ApplyOutcome {
  if (typeof cmd.paused !== 'boolean') return reject(state, cmd, 'invalid command')
  if (!Object.values(state.buildings).some((b) => b.kind === 'pantry')) return reject(state, cmd, 'nothing there')
  const next = structuredClone(state)
  for (const b of Object.values(next.buildings)) {
    setPaused(b, cmd.paused)
  }
  return { state: next, result: { ok: true } }
}

/** Accept or cancel today's catering order (build phase; GAME_DESIGN 6.5). Rejections come from catering.ts. */
function setCateringCommand(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'setCatering' }>): ApplyOutcome {
  const next = structuredClone(state)
  const why = setCatering(next, defs, cmd.accept)
  if (why !== null) return reject(state, cmd, why)
  return { state: next, result: { ok: true } }
}

/** Menu commands only work between days: service says so, every other non-build phase is 'wrong phase'. */
function menuPhaseProblem(state: GameState): RejectReason | null {
  if (state.phase === 'build') return null
  return state.phase === 'service' ? 'Menu is locked during service' : 'wrong phase'
}

/**
 * Set the menu to exactly `dishes` (in that order). Dishes already on the menu keep their
 * price; new ones start at the reference price. Every dish must exist and be unlocked, the
 * list must have no duplicates and fit the tier's menu cap (add-ons count against DRINK_MENU_CAP or SIDE_MENU_CAP instead). An empty menu is allowed.
 */
function setMenu(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'setMenu' }>): ApplyOutcome {
  const phaseWhy = menuPhaseProblem(state)
  if (phaseWhy !== null) return reject(state, cmd, phaseWhy)
  const list: unknown = cmd.dishes
  if (!Array.isArray(list) || new Set(list).size !== list.length) return reject(state, cmd, 'invalid command')
  const dishes: string[] = []
  for (const d of list) {
    if (typeof d !== 'string' || defs.dishes[d] === undefined) return reject(state, cmd, 'invalid command')
    dishes.push(d)
  }
  if (dishes.some((d) => !state.unlocked.includes(d))) return reject(state, cmd, 'locked recipe')
  // Add-ons have their own caps, drinks and sides apart; only dishes count against the tier's menu cap (GAME_DESIGN 6.1).
  const addOns = dishes.filter((d) => defs.dishes[d].addOn === true)
  const count = (group: AddOnGroup): number => addOns.filter((d) => addOnGroup(defs.dishes[d]) === group).length
  if (count('drink') > DRINK_MENU_CAP) return reject(state, cmd, 'too many drinks')
  if (count('side') > SIDE_MENU_CAP) return reject(state, cmd, 'too many sides')
  if (count('dessert') > DESSERT_MENU_CAP) return reject(state, cmd, 'too many desserts')
  if (dishes.length - addOns.length > MENU_CAP[state.tier]) return reject(state, cmd, 'menu full')
  const next = structuredClone(state)
  next.menu = dishes.map((dish) => ({
    dish,
    price: state.menu.find((m) => m.dish === dish)?.price ?? defs.dishes[dish].refPrice,
  }))
  return { state: next, result: { ok: true } }
}

/** Change the price of a dish on the menu (whole cents, 10-cent steps, 50% to 300% of the reference). */
function setPrice(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'setPrice' }>): ApplyOutcome {
  const phaseWhy = menuPhaseProblem(state)
  if (phaseWhy !== null) return reject(state, cmd, phaseWhy)
  const def = typeof cmd.dish === 'string' ? defs.dishes[cmd.dish] : undefined
  if (def === undefined) return reject(state, cmd, 'invalid command')
  const index = state.menu.findIndex((m) => m.dish === cmd.dish)
  if (index < 0) return reject(state, cmd, 'not on menu')
  const why = priceProblem(def.refPrice, cmd.cents)
  if (why !== null) return reject(state, cmd, why)
  const next = structuredClone(state)
  next.menu[index].price = cmd.cents
  return { state: next, result: { ok: true } }
}

/** Pay the dish's unlock cost; it can then go on the menu and be set on an assembler. */
function unlockRecipe(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'unlockRecipe' }>): ApplyOutcome {
  const phaseWhy = menuPhaseProblem(state)
  if (phaseWhy !== null) return reject(state, cmd, phaseWhy)
  const def = typeof cmd.dish === 'string' ? defs.dishes[cmd.dish] : undefined
  if (def === undefined) return reject(state, cmd, 'invalid command')
  if (state.unlocked.includes(cmd.dish)) return reject(state, cmd, 'already unlocked')
  if (def.requiresTier !== undefined && TIER_RANK[def.requiresTier] > TIER_RANK[state.tier]) return reject(state, cmd, 'locked by tier')
  if (state.money < def.unlockCost) return reject(state, cmd, 'cannot afford')
  const next = structuredClone(state)
  next.money -= def.unlockCost
  next.unlocked.push(cmd.dish)
  return { state: next, result: { ok: true } }
}

/** build -> service: the clock restarts at 0 and today's stats are fresh. */
function openService(state: GameState, cmd: Command): ApplyOutcome {
  if (state.phase !== 'build') return reject(state, cmd, 'wrong phase')
  const next = structuredClone(state)
  next.phase = 'service'
  next.dayTick = 0
  next.today = emptyDayStats(next.day)
  next.repAtDayStart = reputationOf(next)
  return { state: next, result: { ok: true } }
}

/**
 * Pay $250 once every stall goal is done: stall -> restaurant. The menu cap, the waiting
 * capacity, the arrival factor and fast belts all read `state.tier`, so nothing else changes.
 */
function upgradeTier(state: GameState, defs: Defs, cmd: Command): ApplyOutcome {
  const why = upgradeProblem(state, defs)
  if (why !== null) return reject(state, cmd, why)
  const next = structuredClone(state)
  // The stall kitchen, saved for the franchise starter kitchen perk (GAME_DESIGN 8.2); taken before the tier changes.
  next.stallKit = blueprintOf(state, defs)
  next.money -= UPGRADE_COST
  next.tier = 'restaurant'
  next.tierProfitStart = next.totals.profit
  next.tierDay = next.day
  next.events.push({ type: 'tierUpgraded', tick: next.tick, cost: UPGRADE_COST })
  return { state: next, result: { ok: true } }
}

/** Pay for one restaurant upgrade (GAME_DESIGN 6.4): build phase, restaurant tier, once each. */
function buyUpgrade(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'buyUpgrade' }>): ApplyOutcome {
  const why = buyUpgradeProblem(state, defs, cmd.id)
  const def = defs.upgrades?.find((u) => u.id === cmd.id)
  if (why !== null || def === undefined) return reject(state, cmd, why ?? 'invalid command')
  const next = structuredClone(state)
  next.money -= def.cost
  next.upgrades = [...(next.upgrades ?? []), def.id]
  next.events.push({ type: 'upgradeBought', tick: next.tick, id: def.id, cost: def.cost })
  return { state: next, result: { ok: true } }
}

/**
 * Open the next branch (GAME_DESIGN 8.1): pay the blueprint's value plus the fee, run the test day at the fixed
 * next site and store it as the branch's expectation. Refused when the test day would not make money.
 */
function openBranch(state: GameState, defs: Defs, cmd: Command): ApplyOutcome {
  const why = openBranchProblem(state, defs)
  const area = nextArea(state, defs)
  if (why !== null || area === null) return reject(state, cmd, why ?? 'branch limit')
  const blueprint = branchBlueprintOf(state, defs)
  const id = nextBranchId(state)
  const expected = testBranch(state, defs, blueprint, area, id)
  if (!profitable(expected, area, scaledRent(state, defs, area.rent))) return reject(state, cmd, 'branch would lose money')
  const cost = openBranchCost(state, defs)
  const next = structuredClone(state)
  next.money -= cost
  next.branches = [...(next.branches ?? []), { id, areaId: area.id, openedDay: next.day, blueprintDay: next.day, refits: 0, blueprint, expected }]
  next.events.push({ type: 'branchOpened', tick: next.tick, id, areaId: area.id, cost })
  return { state: next, result: { ok: true } }
}

/** What a retest of an open branch changes (a refit, a paid retest, a local menu or its removal). */
type Retest = {
  blueprint: Blueprint
  local: BranchLocal | undefined
  manager: boolean
  cost: number
  /** Refuse when the test day does not cover rent and wage. */
  mustProfit: boolean
  event: SimEvent
}

/** Run the branch's test day again with `change` and store it; `blueprintDay` becomes today (the season ratio reads it). */
function retestBranch(state: GameState, defs: Defs, cmd: Command, branch: Branch, change: Retest): ApplyOutcome {
  const area = defs.branchAreas?.find((a) => a.id === branch.areaId)
  if (area === undefined) return reject(state, cmd, 'invalid command')
  const expected = testBranch(state, defs, change.blueprint, area, branch.id, change.local)
  const wage = wageOf({ manager: change.manager ? true : undefined })
  if (change.mustProfit && !profitable(expected, area, scaledRent(state, defs, area.rent), wage)) {
    return reject(state, cmd, 'branch would lose money')
  }
  const next = structuredClone(state)
  next.money -= change.cost
  const target = branchById(next, branch.id)
  if (target === undefined) return reject(state, cmd, 'no such branch')
  target.blueprint = change.blueprint
  target.expected = expected
  target.blueprintDay = next.day
  if (change.manager) target.manager = true
  else delete target.manager
  if (change.local === undefined) delete target.local
  else target.local = change.local
  if (change.event.type === 'branchRefit') target.refits += 1
  next.events.push(change.event)
  return { state: next, result: { ok: true } }
}

/** Copy the current flagship kitchen to branch `id` again: new blueprint, new test day, same site. */
function refitBranch(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'refitBranch' }>): ApplyOutcome {
  const why = refitProblem(state, defs, cmd.id)
  const branch = branchById(state, cmd.id)
  if (why !== null || branch === undefined) return reject(state, cmd, why ?? 'invalid command')
  const blueprint = branchBlueprintOf(state, defs)
  const cost = refitCost(state, defs, branch)
  return retestBranch(state, defs, cmd, branch, {
    blueprint,
    local: prunedLocal(blueprint, branch.local, defs),
    manager: branch.manager === true,
    cost,
    mustProfit: true,
    event: { type: 'branchRefit', tick: state.tick, id: branch.id, cost },
  })
}

/** Pay to run branch `id`'s test day again today: same blueprint, local menu and manager; only the result changes. */
function retestForFee(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'retestBranch' }>): ApplyOutcome {
  const why = retestProblem(state, cmd.id)
  const branch = branchById(state, cmd.id)
  if (why !== null || branch === undefined) return reject(state, cmd, why ?? 'no such branch')
  return retestBranch(state, defs, cmd, branch, {
    blueprint: branch.blueprint,
    local: branch.local,
    manager: branch.manager === true,
    cost: BRANCH_RETEST_FEE,
    mustProfit: true,
    event: { type: 'branchRetest', tick: state.tick, id: branch.id, cost: BRANCH_RETEST_FEE },
  })
}

/**
 * Hire or dismiss a branch manager (GAME_DESIGN 8.1). Hiring costs nothing. Dismissing restores the standard
 * menu: with a local menu in effect the test day runs again (free, allowed even when the result is poor).
 */
function setManager(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'setManager' }>): ApplyOutcome {
  const why = managerProblem(state, cmd.id, cmd.hired)
  const branch = branchById(state, cmd.id)
  if (why !== null || branch === undefined) return reject(state, cmd, why ?? 'no such branch')
  const event: SimEvent = { type: 'managerSet', tick: state.tick, id: branch.id, hired: cmd.hired }
  if (!cmd.hired && branch.local !== undefined) {
    return retestBranch(state, defs, cmd, branch, { blueprint: branch.blueprint, local: undefined, manager: false, cost: 0, mustProfit: false, event })
  }
  const next = structuredClone(state)
  const target = branchById(next, branch.id)
  if (target === undefined) return reject(state, cmd, 'no such branch')
  if (cmd.hired) target.manager = true
  else delete target.manager
  next.events.push(event)
  return { state: next, result: { ok: true } }
}

/** Apply a managed branch's local menu (GAME_DESIGN 8.1): pay the fee and run the test day again. */
function setBranchMenu(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'setBranchMenu' }>): ApplyOutcome {
  const why = branchMenuProblem(state, defs, cmd.id, cmd.off, cmd.pricePercent)
  const branch = branchById(state, cmd.id)
  if (why !== null || branch === undefined) return reject(state, cmd, why ?? 'no such branch')
  const local = cmd.off.length === 0 && cmd.pricePercent === 100 ? undefined : { off: [...cmd.off], pricePercent: cmd.pricePercent }
  return retestBranch(state, defs, cmd, branch, {
    blueprint: branch.blueprint,
    local,
    manager: true,
    cost: BRANCH_MENU_FEE,
    mustProfit: true,
    event: { type: 'branchMenuSet', tick: state.tick, id: branch.id, cost: BRANCH_MENU_FEE },
  })
}

/**
 * Close branch `id` (GAME_DESIGN 8.1): part of its kitchen value comes back (the opening fee is lost). Like
 * selling a building the refund only raises the money: it is no day's profit and `chainProfit` is unchanged.
 * Closing the last branch removes `branches` (absent, as before the first opening). Done goals stay done.
 */
function closeBranch(state: GameState, cmd: Extract<Command, { type: 'closeBranch' }>): ApplyOutcome {
  const why = closeProblem(state, cmd.id)
  const branch = branchById(state, cmd.id)
  if (why !== null || branch === undefined) return reject(state, cmd, why ?? 'no such branch')
  const refund = closeRefund(branch)
  const next = structuredClone(state)
  const left = (next.branches ?? []).filter((b) => b.id !== branch.id)
  if (left.length === 0) delete next.branches
  else next.branches = left
  next.money += refund
  next.events.push({ type: 'branchClosed', tick: next.tick, id: branch.id, areaId: branch.areaId, refund })
  return { state: next, result: { ok: true } }
}

/**
 * Buy the next grid size (`defs.expansions[state.expansion]`). Buildings and the items inside
 * them stay at their coordinates; only the tile index is rebuilt for the new width.
 */
function buyExpansion(state: GameState, defs: Defs, cmd: Command): ApplyOutcome {
  const why = expansionProblem(state, defs)
  const step = nextExpansion(state, defs)
  if (why !== null || step === null) return reject(state, cmd, why ?? 'no more expansions')
  const next = structuredClone(state)
  const tiles = new Array<number | null>(step.width * step.height).fill(null)
  for (let i = 0; i < state.tiles.length; i += 1) {
    const id = state.tiles[i]
    if (id === null) continue
    tiles[Math.floor(i / state.width) * step.width + (i % state.width)] = id
  }
  next.tiles = tiles
  next.width = step.width
  next.height = step.height
  next.expansion += 1
  next.money -= step.cost
  next.events.push({ type: 'expanded', tick: next.tick, width: step.width, height: step.height, cost: step.cost })
  return { state: next, result: { ok: true } }
}

/**
 * Add `cents` so the player can afford the suggested salad line. Build or service only.
 * The UI asks once, for the shortfall; anything above TUTORIAL_HELP_CAP is refused.
 */
function tutorialHelp(state: GameState, cmd: Extract<Command, { type: 'tutorialHelp' }>): ApplyOutcome {
  if (state.phase !== 'build' && state.phase !== 'service') return reject(state, cmd, 'wrong phase')
  if (!Number.isInteger(cmd.cents) || cmd.cents < 1 || cmd.cents > TUTORIAL_HELP_CAP) return reject(state, cmd, 'invalid command')
  const next = structuredClone(state)
  next.money += cmd.cents
  next.events.push({ type: 'tutorialHelp', tick: next.tick, cents: cmd.cents })
  return { state: next, result: { ok: true } }
}

/** Pay the away shifts (GAME_DESIGN 4): any phase, money and one event only. */
function collectAway(state: GameState, cmd: Extract<Command, { type: 'collectAway' }>): ApplyOutcome {
  if (state.tier !== 'restaurant') return reject(state, cmd, 'locked by tier')
  if (!Number.isInteger(cmd.shifts) || cmd.shifts < 1 || cmd.shifts > AWAY_SHIFT_CAP) return reject(state, cmd, 'invalid command')
  const { total } = awayPay(state, cmd.shifts)
  if (total <= 0) return reject(state, cmd, 'invalid command')
  const next = structuredClone(state)
  next.money += total
  next.events.push({ type: 'awayCollected', tick: next.tick, shifts: cmd.shifts, cents: total })
  return { state: next, result: { ok: true } }
}

/** Mutates `state`: keep the dining room, or drop the field when it has no piece and no waiter. */
function setDining(state: GameState, dining: Dining): void {
  if (dining.pieces.length === 0 && dining.waiters === 0) delete state.dining
  else state.dining = dining
}

/** Buy a dining piece and put it on a free tile (GAME_DESIGN 6.7). Not in build undo: the refund is full. */
function placeDining(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'placeDining' }>): ApplyOutcome {
  const why = placeDiningProblem(state, defs, cmd.piece, cmd.x, cmd.y)
  if (why !== null || defs.dining === undefined) return reject(state, cmd, why ?? 'invalid command')
  const next = structuredClone(state)
  next.money -= defs.dining.pieces[cmd.piece].cost
  setDining(next, {
    pieces: [...(next.dining?.pieces ?? []), { piece: cmd.piece, x: cmd.x, y: cmd.y }],
    waiters: next.dining?.waiters ?? 0,
  })
  return { state: next, result: { ok: true } }
}

/** Why the dining room cannot be changed right now, or null. */
function diningProblem(state: GameState): RejectReason | null {
  if (state.phase !== 'build') return 'wrong phase'
  return state.tier === 'restaurant' ? null : 'locked by tier'
}

function removeDining(state: GameState, defs: Defs, cmd: Extract<Command, { type: 'removeDining' }>): ApplyOutcome {
  const why = diningProblem(state)
  if (why !== null) return reject(state, cmd, why)
  if (!Number.isInteger(cmd.x) || !Number.isInteger(cmd.y)) return reject(state, cmd, 'invalid command')
  const found = state.dining?.pieces.find((p) => p.x === cmd.x && p.y === cmd.y)
  if (found === undefined || state.dining === undefined || defs.dining === undefined) return reject(state, cmd, 'nothing there')
  const next = structuredClone(state)
  next.money += defs.dining.pieces[found.piece].cost
  setDining(next, { pieces: state.dining.pieces.filter((p) => p !== found).map((p) => ({ ...p })), waiters: state.dining.waiters })
  return { state: next, result: { ok: true } }
}

function setWaiters(state: GameState, cmd: Extract<Command, { type: 'setWaiters' }>): ApplyOutcome {
  const why = diningProblem(state)
  if (why !== null) return reject(state, cmd, why)
  if (!Number.isInteger(cmd.count) || cmd.count < 0 || cmd.count > WAITER_MAX) return reject(state, cmd, 'invalid command')
  const next = structuredClone(state)
  setDining(next, { pieces: next.dining?.pieces ?? [], waiters: cmd.count })
  return { state: next, result: { ok: true } }
}

/** summary or won -> build: the next day starts (day + 1, clock back to 0). */
function dismissSummary(state: GameState, cmd: Command): ApplyOutcome {
  if (state.phase !== 'summary' && state.phase !== 'won') return reject(state, cmd, 'wrong phase')
  const next = structuredClone(state)
  next.phase = 'build'
  next.day += 1
  next.dayTick = 0
  return { state: next, result: { ok: true } }
}

function dispatchCommand(state: GameState, defs: Defs, cmd: Command): ApplyOutcome {
  if (typeof cmd !== 'object' || cmd === null) return reject(state, cmd, 'invalid command')
  switch (cmd.type) {
    case 'place':
      return place(state, defs, cmd)
    case 'remove':
      return remove(state, defs, cmd.x, cmd.y)
    case 'rotate':
      return rotate(state, cmd.x, cmd.y)
    case 'configure':
      return configure(state, defs, cmd)
    case 'setPantriesPaused':
      return setPantriesPaused(state, cmd)
    case 'setCatering':
      return setCateringCommand(state, defs, cmd)
    case 'setMenu':
      return setMenu(state, defs, cmd)
    case 'setPrice':
      return setPrice(state, defs, cmd)
    case 'unlockRecipe':
      return unlockRecipe(state, defs, cmd)
    case 'openService':
      return openService(state, cmd)
    case 'dismissSummary':
      return dismissSummary(state, cmd)
    case 'buyExpansion':
      return buyExpansion(state, defs, cmd)
    case 'upgradeTier':
      return upgradeTier(state, defs, cmd)
    case 'buyUpgrade':
      return buyUpgrade(state, defs, cmd)
    case 'tutorialHelp':
      return tutorialHelp(state, cmd)
    case 'collectAway':
      return collectAway(state, cmd)
    case 'placeDining':
      return placeDining(state, defs, cmd)
    case 'removeDining':
      return removeDining(state, defs, cmd)
    case 'setWaiters':
      return setWaiters(state, cmd)
    case 'openBranch':
      return openBranch(state, defs, cmd)
    case 'refitBranch':
      return refitBranch(state, defs, cmd)
    case 'retestBranch':
      return retestForFee(state, defs, cmd)
    case 'closeBranch':
      return closeBranch(state, cmd)
    case 'setManager':
      return setManager(state, defs, cmd)
    case 'setBranchMenu':
      return setBranchMenu(state, defs, cmd)
    default:
      return reject(state, cmd, 'invalid command')
  }
}

/** Apply a command. A command that goes through also re-checks the goals (e.g. 5 dishes on the menu). */
export function applyCommand(state: GameState, defs: Defs, cmd: Command): ApplyOutcome {
  const out = dispatchCommand(state, defs, cmd)
  if (out.result.ok) updateGoals(out.state, defs)
  return out
}
