// Scripted "efficient player" for the journey simulation (harness only, measurement).
// It drives the sim ONLY through applyCommand, with the same commands the UI sends, and
// never edits state directly. A rejected command is recorded as a failure, not hidden.
//
// Policy (all decisions are made in the build phase at the start of a day):
//  1. Day 1: build the fries line from the tutorial hint layout (chopper (2,2), fryer (4,2), belts).
//  2. Stall tier, strict priority: salad, soup, rice bowl (each unlocks its recipe, builds its
//     line, puts the dish on the menu at the reference price). Rice bowl needs the 10x8 grid
//     (its dish reaches the pass from the east, tile (8,2)). Once all four stall goals are done
//     the player saves UPGRADE_COST instead of buying more stall lines.
//  3. Upgrade to restaurant as soon as the goals are done and the money is there.
//  4. Restaurant tier: buy the 12x9 grid, build the sandwich line, put it on the menu (5 dishes,
//     goal 5 needs 10+ sold of each of 5 dishes in one day). When last day's fries customers gave
//     up (patience) a second fryer line is built (column x = 9, joining the merger at (8,3)).
//  5. Prices stay at the reference prices. Nothing is bought during service.
//  6. Pantries are paused for the last PAUSE_LEAD_TICKS of each day (overnight cleanup would bin
//     what is left on the line) and resumed at the next build phase (pausePolicy.ts; `pausePantries: false` turns it off).
//
// Pass sides (8x6 start): W fries, N salad, S soup. The 4th side E (8,2) needs the 10x8 grid:
// rice bowl uses it; the sandwich and the second fryer JOIN the same east column through mergers (round-robin), so three lines share one pass side (head-of-line is possible and is the thing to watch).
// Kitchen map (x to the right, y down; pass at (7,2)):
//   y0-1 salad (assembler (4,0))  -> belts (5..6,0), (7,0..1) south into the pass
//   y2   fries (chopper (2,2), fryer (4,2)) -> belts (5..6,2)
//   y3   soup  (chopper (2,3), stove (4,3)) -> belts (5..6,3), (7,3) north
//   y4-5 rice bowl (assembler (4,4)) -> belts (5..7,4), mergers (8,4) and (8,3) north, belt (8,2) west
//   y6-8 sandwich (assembler (4,7), lettuce chopper (4,6) from the north) -> (5..7,7), (8,5..7) north into the merger (8,4)
//   x = 9 second fryer line (pantry (9,7), chopper (9,6), fryer (9,4)) -> (9,3) west into the merger (8,3)
// Shared side: since 2026-11-22 the pass shelf never blocks (a 5th copy of a dish drops the oldest
// unsold one, counted as waste), so a full shelf can no longer starve the other lines. What is left is
// waste: every line out-produces demand and the surplus is thrown away at the pass, which eats profit
// (without the throttle 4 of 30 seeds never make the $300 day in 40 days). So the player still slows
// the pantries of the lines that share the east side to 80 ticks (an interval is a real pantry
// setting); `sharedInterval: 20` shows the unthrottled result.
// The "cautious" variant buys one project a day and keeps a bigger cash reserve.
// Restaurant growth (2026-11-23): the second fryer line is preceded by PASS2, a second pass at (9,2) bought for
// $400 (needs the 10x8 grid), and its last belt (9,3) then faces NORTH into that pass instead of west into
// the merger (8,3), so the fries stop sharing the east side. `pass2: false` keeps the old west join. Once every
// dish line is built the player buys the restaurant upgrades in the order tables, sign, music, plates
// whenever the cash reserve is kept (`upgrades: false` turns that off).
// Pro stations (2026-11-24): at the restaurant tier, the first day after fries customers gave up (2 or more) the
// player swaps the fries fryer for a pro fryer (sell the base one at 100%, place the pro one in the same tile); only
// if fries customers still give up on a later day does the second fryer line follow. `pro: false` turns it off.
// Chain stage (2026-11-24, `chain: true`): after the restaurant end screen (state.won) the player dismisses it and keeps
// playing the SAME kitchen (the restaurant purchases above still run). In every build phase, after the menu is synced:
//  a. OPEN the next branch when openBranchProblem is null and the cost still leaves the flagship's operating reserve
//     (reserveNow(), the same reserve the upgrade buying keeps). A 'branch would lose money' refusal is not a failure
//     (the player just tries again on a later day, e.g. after a refit-worthy kitchen change).
//  b. REFIT a branch when its blueprint differs from the kitchen AND the kitchen gained value since the branch's copy
//     (branchBlueprintOf(...).value > branch.blueprint.value; a menu or price change alone is not worth the $250 fee) AND the
//     refit cost leaves the reserve. The player never closes or sells (there is no such command).
// The run stops at the chain end screen (state.chainWon). Without `chain` it stops at the restaurant end screen as before.
// Trends (restaurant tier): when the trending dish comes off a slowed line (rice bowl, sandwich, the second fryer
// line), that line's pantries run at TREND_INTERVAL for the day, then go back (`trendSupply: false` turns it off).
// Seasons: in the first autumn with all dish lines built, the player adds the second pass if needed and a pumpkin soup line
// (pantry (11,2), stove (10,2), west into the second pass), lists it in autumn only and pauses its pantry the rest
// of the year (`seasonal: false`). The other three seasonal dishes are not built.
// Drinks (2026-12-06, `drinks: true`): once the second pass is in, the sandwich line is built and a second line serves into
// that pass (the second fryer line, or the pumpkin soup), the player unlocks lemonade ($60) and builds a lemonade line on the free
// north side of the second pass: pantry (11,1) facing west, belt (10,1) west, blender (9,1) facing south into the pass (9,2). The
// lemonade goes on the menu (drinks have their own cap of 2, not counted in the 6 dishes). A drink only sells with a dish
// served from the SAME pass, so the pass 2 dishes are the ones that bring it. `drinks: false` or absent leaves everything as before.
// Two-dish orders (2026-12-17): the offer is declined unless BOTH dishes can be made (`canCater` on each), and both dishes' slowed lines run at CATERING_INTERVAL.
// Catering (2026-12-06, `catering: true`, GAME_DESIGN 6.5): at the restaurant tier, in the build phase after the menu is synced,
// the player accepts a catering offer (`cateringOffer`) only when the dish's line can make surplus copies (`canCater`: the rice
// bowl line is stove-bound and the pumpkin soup line is small, so those are declined; a paused pantry also declines), and the
// accepted dish's slowed line runs at CATERING_INTERVAL that day. Two chain-stage changes come with it (a branch copies the
// pantry intervals and keeps the test-day result of its opening day, so both made a branch poor for good): the day's boosted
// intervals are set after the branch policy, and a branch whose test day earns under BRANCH_MIN_EXPECTED is opened a day later.
// `catering: false` or absent changes none of this, so the run is byte-identical to before.
// Pizza (2026-12-07, `pizza: true`, oven plan): after every dish line and restaurant upgrade is built (and the second pass), the player buys
// the 14x11 grid (a 3-input assembler has only 2 free input faces on 12x9), unlocks pizza ($150) and builds the pizza line east of the
// second fryer column: assembler (10,4) facing north into a belt (10,3) that side-loads the pass belt (9,3); dough pantry (10,7), chopper (10,6)
// and oven (10,5) into its back; tomato pantry (11,6) and chopper (11,5) into its second tile; cheese pantry (12,4) from the east.
// Outside autumn pizza takes the 6th menu slot; in autumn the pumpkin soup keeps it, pizza is left off the menu and its three pantries are
// paused (like the pumpkin pantry out of season). Garlic bread is never built. `pizza: false` or absent changes nothing (byte-identical).
// Dessert (2026-12-17, `dessert: true`, dessert plan): after every other line, upgrade and (with `pizza`) the pizza line, the player
// unlocks ice cream ($60) and builds a freezer line on the free top row east of the salad line: milk pantry (11,0) facing west, freezer
// (10,0) facing west, belts (9,0) and (8,0) west, side-loading the salad belt (7,0) into the first pass. Ice cream takes the dessert
// slot of the menu (its own cap of 1). The sundae (a second feed of chopped fruit) is not built: no pass side is free. The pantry
// runs slowed (DESSERT_INTERVAL) because ice cream melts in 300 ticks. `dessert: false` or absent changes nothing (byte-identical).
// Pasta (2026-12-28, `pasta: true`, pasta plan; not with `pizza`, which uses the same tiles): after every dish line, restaurant upgrade and the
// second pass, the player buys the 14x11 grid and builds in two steps. First spaghetti: dough pantry (11,10), chopper (11,9), boiler (11,8) and a
// splitter (11,7) that shares the fresh pasta between two assemblers, tomato pantry (11,6) and chopper (11,5), assembler (10,4) into a merger
// (10,3) that side-loads the pass belt (9,3). Then mac and cheese: assembler (12,4) with a cheese pantry (13,5), back into the same merger.
// Six dish slots are too few, so once both are built the soup leaves the menu and its pantry (0,3) is paused; in autumn the pumpkin soup takes
// a slot, mac and cheese is left off and its cheese pantry is paused. `pasta: false` or absent changes nothing (byte-identical).
// Sushi (2026-12-31, `sushi: true`, sushi plan; not with `pizza` or `pasta`, which use the same tiles): built like pasta, when every dish line,
// restaurant upgrade and the second pass are in. First fish sushi: rice pantry (11,10), belt (11,9), stove (11,8) and a splitter (11,7) that shares
// the cooked rice between two assemblers, fish pantry (11,6) and chopper (11,5), assembler (10,4) into a merger (10,3) on the pass belt (9,3).
// Then the cucumber roll: assembler (12,4), cucumber chopper (13,5) and pantry (13,6), back into the same merger. The menu follows pasta: once
// both are built the soup leaves it and its pantry is paused; in autumn the cucumber roll is left off and its pantry is paused.
// `sushi: false` or absent changes nothing (byte-identical).
// Managers (2026-12-28, `managers: true`, GAME_DESIGN 8.1): after the chain policy the player hires a manager at each branch without
// one (cash above the reserve), runs the test day at every local price level on the state as it is and applies the best one when it is
// not the standard 100% (the $50 fee, reserve kept). No dish is switched off. Absent or false changes nothing.
//
// Dining room (2026-12-28, `dining: true`, GAME_DESIGN 6.7): once every restaurant upgrade is bought, the player buys DINING_GROUPS
// in order whenever the cash reserve is kept: each is 4 tables (with a plant under each table of row 2) and one more waiter. Tables fill
// rows 2 and 0, plants row 3, row 1 is the aisle. `dining: false` or absent changes nothing (byte-identical).
// Same seed gives the same run (it only uses applyCommand and runTicks).

import { BRANCH_MENU_FEE, BRANCH_MENU_PRICE_PERCENTS, PANTRY_DEFAULT_INTERVAL, UPGRADE_COST } from '../sim/constants.ts'
import { applyCommand } from '../sim/commands.ts'
import { reputationOf } from '../sim/customers.ts'
import { awayPay } from '../sim/away.ts'
import { AWAY_SHIFT_CAP } from '../sim/constants.ts'
import { profitOf } from '../sim/economy.ts'
import { createRun } from '../sim/franchise.ts'
import { stateHash } from '../sim/hash.ts'
import { allGoalsDone, upgradeProblem } from '../sim/goals.ts'
import { branchBlueprintOf, sameBlueprint } from '../sim/blueprint.ts'
import { cateringOffer } from '../sim/catering.ts'
import { prestigeOf } from '../sim/prestige.ts'
import { openBranchCost, openBranchProblem, refitCost, refitProblem, testBranch } from '../sim/branches.ts'
import { buildingAt, placeCost } from '../sim/grid.ts'
import { currentSeason } from '../sim/season.ts'
import { currentTrend } from '../sim/trend.ts'
import { applyLayout } from '../sim/layout.ts'
import { LAYOUTS, LAYOUT_SETUP } from '../content/layouts.ts'
import { resumeAfterDay, runServiceDay } from './pausePolicy.ts'
import { criticArrivalTick, criticDay } from '../sim/critic.ts'
import type { Command, DayStats, Defs, Dir, GameState, MetaState, SimEvent } from '../sim/types.ts'

/** Stress test `starveCritics`: pantries stop this many ticks before the critic arrives and stay stopped this long after. */
const STARVE_LEAD_TICKS = 300
const STARVE_SPAN_TICKS = 450

export type PlayerOptions = {
  cautious?: boolean
  maxDays?: number
  /** Keep playing after the end screen (diagnostics: steady state with the full kitchen). */
  continueAfterWin?: boolean
  /** Pantry emit interval (ticks) of the rice bowl and sandwich lines, which share the east pass side. Default 80. */
  sharedInterval?: number
  /** Second fryer line: 'auto' (when fries customers gave up), 'always' (right after the upgrade) or 'never'. Default 'auto'. */
  secondFryer?: 'auto' | 'always' | 'never'
  /** Pause all pantries for the last PAUSE_LEAD_TICKS of each day and resume them next morning. Default true. */
  pausePantries?: boolean
  /** Buy the restaurant upgrades once every dish line is built. Default true. */
  upgrades?: boolean
  /** Buy a second pass for the second fryer line. Default true. */
  pass2?: boolean
  /** Swap the fries fryer for a pro fryer when fries customers gave up (restaurant tier). Default true. */
  pro?: boolean
  /** Speed up a slowed line on the day its dish trends. Default true. */
  trendSupply?: boolean
  /** Build the pumpkin soup line in autumn (needs the second pass). Default true. */
  seasonal?: boolean
  /**
   * At prestige tier 2 and up (branch limit 4): after the chain end screen keep playing up to FOURTH_BRANCH_EXTRA_DAYS more days and open the
   * 4th branch when affordable and its test day clears BRANCH_MIN_EXPECTED. The chain end screen day does not move; tier 0 and 1 are unchanged. Default false.
   */
  fourthBranch?: boolean
  /** Keep playing after the restaurant end screen: open and refit branches until the chain end screen. Default false. */
  chain?: boolean
  /** Start from `createRun(defs, seed, meta)` (franchise perks and recipe book; seed is the base seed). Default: no meta, the plain start. */
  meta?: MetaState
  /**
   * Start with this dev layout already built (its stations, unlocked dishes and menu) at no cost; the cash stays the start cash.
   * Only the first run (no meta): a later run starts from its own franchise kitchen. Projects of the script that the layout already covers count as built. Only layouts that contain the script's fries line fit (START_LAYOUTS in args.ts); a layout that sets the tier is refused.
   */
  startLayout?: string
  /**
   * Stress test for the Press pass rule: on every critic day the pantries are paused from STARVE_LEAD_TICKS before the critic
   * arrives until STARVE_SPAN_TICKS after, so the line runs dry and the critic is often served late or not at all.
   */
  starveCritics?: boolean
  /** Build the lemonade line at the second pass and list lemonade (restaurant tier, drinks pack). Default false here; the CLI turns it on unless `--no-drinks`. */
  drinks?: boolean
  /** Accept the catering offers whose dish line can fill them (`canCater`), and open a branch only on a good test day (GAME_DESIGN 6.5). Default false here; the CLI turns it on only with `--catering`. */
  catering?: boolean
  /** Build the pizza line (oven pack) once everything else is built and keep pizza on the menu outside autumn. Default false here; see args.ts. */
  pizza?: boolean
  /** Variant measured once in the oven plan (Step 5): with pizza built, the soup leaves the menu all year and its pantry (0,3) is paused. Default false. */
  pizzaForSoup?: boolean
  /** Build the two pasta lines (boiler) once everything else is built and keep spaghetti and mac and cheese on the menu. Default false; the CLI turns it on only with `--pasta`. */
  pasta?: boolean
  /** Build the two sushi lines once everything else is built and keep fish sushi and the cucumber roll on the menu. Default false; the CLI turns it on only with `--sushi`. */
  sushi?: boolean
  /** Build the ice cream line (dessert pack) after every other project and list ice cream. Default false; the CLI turns it on only with `--dessert`. */
  dessert?: boolean
  /** Collect a full away absence (all shifts, GAME_DESIGN 4) at the start of every AWAY_EVERY_DAYS-th day. Default false. */
  away?: boolean
  /** Furnish the dining room and hire waiters after the restaurant upgrades (GAME_DESIGN 6.7). Default false. */
  dining?: boolean
  /** Hire a manager at each branch and keep the best local price level (GAME_DESIGN 8.1). Default false. */
  managers?: boolean
}

export type DayLog = {
  day: number
  tier: 'stall' | 'restaurant'
  /** Cents at the start of the day (after the build phase). */
  moneyStart: number
  menuSize: number
  customers: number
  served: number
  /** Whole percent of customers served (0 when nobody came). */
  servedPct: number
  /** Cents: sales minus ingredient cost. */
  profit: number
  rep: number
  lostPatience: number
  lostNoMatch: number
  lostFull: number
  /** Customers of this day who ordered fries and gave up. */
  friesPatience: number
  /** Fries the fryers finished (one fryer makes at most 40 a day) and fries sold. */
  friesMade: number
  friesServed: number
  /** The day's trending dish (restaurant tier, GAME_DESIGN 9) or null. */
  trend: string | null
  /** The season id on that day (restaurant tier, GAME_DESIGN 9) or null at the stall. */
  season: string | null
  /** Units of the trend dish served that day. */
  trendServed: number
  /** The day's sales and ingredient cost (cents), spoiled waste, and the part of it left at close. */
  sales: number
  ingredientCost: number
  wasteSpoiled: number
  wasteOvernight: number
  /** Was the pumpkin pantry running when the day opened (null before the line is built). */
  pumpkinPantryOn: boolean | null
  /** Pumpkin soup served that day, or null when it was not on the menu. */
  pumpkinServed: number | null
  /** Pizzas sold today and their sales in cents when pizza is on the menu; null otherwise. */
  pizza: { served: number; sales: number } | null
  /** Spaghetti and mac and cheese sold today and their sales in cents when either is on the menu; null otherwise. */
  pasta: { spaghetti: number; macAndCheese: number; sales: number } | null
  /**
   * Fish sushi and cucumber rolls sold today and their sales in cents when either is on the menu; null otherwise. `spoiled` and `leftAtClose` are
   * sushi dishes gone off in service and binned at close, `spoiledOnPass` the part of `spoiled` that went off on a pass shelf, `ingredients` the
   * cucumber, fish and slices gone off in service.
   */
  sushi: { fishSushi: number; cucumberRoll: number; sales: number; spoiled: number; spoiledOnPass: number; leftAtClose: number; ingredients: number } | null
  /** Desserts sold on top of a dish that day, their cents (already in `sales`), ice cream that melted in service and what was binned at close; null when no dessert is on the menu. */
  dessert: { sold: number; revenue: number; melted: number; leftAtClose: number } | null
  /** The food critic's result that day (restaurant tier, GAME_DESIGN 9) or null; the scripted player ignores critics. */
  critic: { stars: number; served: boolean } | null
  /** Reputation when the day opened (to see what a critic did to it). */
  repAtStart: number
  /** Drinks sold on top of a dish that day and the cents they paid (already in `sales`). */
  addOnsSold: number
  addOnRevenue: number
  /** Was there a catering offer for this day (only counted when the player accepts offers, `catering: true`)? */
  cateringOffered: boolean
  /** Was there an offer the player declined (the dish's line cannot fill it, see `canCater`)? */
  cateringDeclined: boolean
  /** The accepted catering order's result that day, or null. */
  catering: { dish: string; qty: number; delivered: number; done: boolean; revenue: number; second?: { dish: string; qty: number; delivered: number } } | null
  /** Cents of flagship rent paid that night (0 at the stall). */
  rent: number
  /**
   * Regulars (GAME_DESIGN 6.8): how many there are after the night, today's visits (served, gave up, stayed home), who
   * left and joined (counts), their tips in cents (already in `sales`) and the happy streak. Null on a day without any.
   */
  regulars: { count: number; served: number; lost: number; home: number; left: number; joined: number; tips: number; streak: number } | null
  /** Cents of tips that day (already in `sales`) and of waiter wages that night. */
  tips: number
  wages: number
  /** Cents of away pay collected in this build phase (`away: true`). */
  away: number
  /** What the player bought before the day. */
  bought: string[]
  /** Cents spent in this build phase at the restaurant tier (the tier fee itself is not counted). */
  spent: number
  /** Net cents (after rent) of each branch's night, by branch id order; empty without branches. */
  branchNets: number[]
  /** Cents spent on opening and refitting branches in this build phase. */
  branchSpent: number
}

export type JourneyResult = {
  seed: string
  days: DayLog[]
  /** Day (state.day when first seen done) per goal id; null when never done. */
  goalDay: Record<string, number | null>
  upgradeDay: number | null
  /** Day the pro fryer was bought, or null. */
  proFryerDay: number | null
  wonDay: number | null
  /** True when the chain stage was played (`chain: true`). */
  chain: boolean
  /** Day the n-th branch was opened (index 0 = first), null when not opened. */
  branchDay: (number | null)[]
  /** Day the chain end screen showed, or null. */
  chainDay: number | null
  /** Cents spent on opening and refitting branches. */
  branchSpent: number
  /** Cents spent on buildings, recipes, grids and restaurant upgrades while at the restaurant tier. */
  restaurantSpent: number
  finalMoney: number
  failures: string[]
  hash: string
  state: GameState
}

type Project = {
  id: string
  dish: string | null
  minWidth: number
  minHeight: number
  needs: string[]
  cmds: Command[]
}

const place = (kind: 'belt' | 'merger' | 'pass' | 'chopper' | 'fryer' | 'stove' | 'blender' | 'oven' | 'freezer' | 'boiler' | 'splitter' | 'assembler' | 'pantry', x: number, y: number, dir: Dir = 1, ingredient?: string): Command =>
  ingredient === undefined ? { type: 'place', kind, x, y, dir } : { type: 'place', kind, x, y, dir, config: { ingredient } }
const belts = (xs: number[], y: number): Command[] => xs.map((x) => place('belt', x, y))
const recipeAt = (x: number, y: number, recipe: string): Command => ({ type: 'configure', x, y, recipe })

/** Pantry emit interval commands (skipped at the default 20): used on the lines that share the east side. */
const throttle = (interval: number, tiles: [number, number][]): Command[] =>
  interval === PANTRY_DEFAULT_INTERVAL ? [] : tiles.map(([x, y]) => ({ type: 'configure', x, y, interval }))

const FRIES: Project = {
  id: 'fries',
  dish: 'fries',
  minWidth: 8,
  minHeight: 6,
  needs: [],
  cmds: [place('belt', 1, 2), place('chopper', 2, 2), place('belt', 3, 2), place('fryer', 4, 2), place('belt', 5, 2), place('belt', 6, 2)],
}
const SALAD: Project = {
  id: 'salad',
  dish: 'salad',
  minWidth: 8,
  minHeight: 6,
  needs: ['fries'],
  cmds: [
    place('pantry', 0, 0, 1, 'lettuce'),
    place('belt', 1, 0),
    place('chopper', 2, 0),
    place('belt', 3, 0),
    place('pantry', 0, 1, 1, 'tomato'),
    place('belt', 1, 1),
    place('chopper', 2, 1),
    place('belt', 3, 1),
    place('assembler', 4, 0),
    recipeAt(4, 0, 'salad'),
    place('belt', 5, 0),
    place('belt', 6, 0),
    place('belt', 7, 0, 2),
    place('belt', 7, 1, 2),
  ],
}
const SOUP: Project = {
  id: 'soup',
  dish: 'soup',
  minWidth: 8,
  minHeight: 6,
  needs: ['fries'],
  cmds: [
    place('pantry', 0, 3, 1, 'tomato'),
    place('belt', 1, 3),
    place('chopper', 2, 3),
    place('belt', 3, 3),
    place('stove', 4, 3),
    place('belt', 5, 3),
    place('belt', 6, 3),
    place('belt', 7, 3, 0),
  ],
}
const rice = (interval: number): Project => ({
  id: 'riceBowl',
  dish: 'riceBowl',
  minWidth: 10,
  minHeight: 8,
  needs: ['fries'],
  cmds: [
    place('pantry', 0, 4, 1, 'rice'),
    place('belt', 1, 4),
    place('stove', 2, 4),
    place('belt', 3, 4),
    place('pantry', 0, 5, 1, 'patty'),
    place('belt', 1, 5),
    place('stove', 2, 5),
    place('belt', 3, 5),
    place('assembler', 4, 4),
    recipeAt(4, 4, 'riceBowl'),
    ...belts([5, 6, 7], 4),
    // Mergers (round-robin) instead of belts at the two joins, so the lines sharing the east side take turns.
    place('merger', 8, 4, 0),
    place('merger', 8, 3, 0),
    place('belt', 8, 2, 3),
    ...throttle(interval, [[0, 4], [0, 5]]),
  ],
})
const sandwich = (interval: number): Project => ({
  id: 'sandwich',
  dish: 'sandwich',
  minWidth: 12,
  minHeight: 9,
  needs: ['riceBowl'],
  cmds: [
    place('pantry', 0, 6, 1, 'lettuce'),
    ...belts([1, 2, 3], 6),
    place('chopper', 4, 6, 2),
    place('pantry', 0, 7, 1, 'bread'),
    ...belts([1, 2, 3], 7),
    place('pantry', 0, 8, 1, 'tomato'),
    place('belt', 1, 8),
    place('chopper', 2, 8),
    place('belt', 3, 8),
    place('assembler', 4, 7),
    recipeAt(4, 7, 'sandwich'),
    ...belts([5, 6, 7], 7),
    place('belt', 8, 7, 0),
    place('belt', 8, 6, 0),
    place('belt', 8, 5, 0),
    ...throttle(interval, [[0, 6], [0, 7], [0, 8]]),
  ],
})
/** Second pass beside the east column (restaurant tier, 10x8 grid): the second fryer line serves into it. */
const PASS2_POS = { x: 9, y: 2 } as const
const PASS2: Project = {
  id: 'pass2',
  dish: null,
  minWidth: 10,
  minHeight: 8,
  needs: ['riceBowl'],
  cmds: [place('pass', PASS2_POS.x, PASS2_POS.y, 3)],
}
/** With the second pass the last belt (9,3) faces north into it; without, west into the merger (8,3). */
const fries2 = (interval: number, pass2: boolean): Project => ({
  id: 'fries2',
  dish: null,
  minWidth: 10,
  minHeight: 8,
  needs: pass2 ? ['pass2'] : ['riceBowl'],
  cmds: [
    place('pantry', 9, 7, 0, 'potato'),
    place('chopper', 9, 6, 0),
    place('belt', 9, 5, 0),
    place('fryer', 9, 4, 0),
    place('belt', 9, 3, pass2 ? 0 : 3),
    ...throttle(interval, [[9, 7]]),
  ],
})

/**
 * Autumn line beside the second pass: a pantry and a stove. Slowed to PUMPKIN_INTERVAL (80 capped sales at about 23
 * a day; 40 sells about 28 and reached the chain end screen sooner over 20 seeds).
 */
const PUMPKIN_INTERVAL = 40
const pumpkin = (interval: number): Project => ({
  id: 'pumpkinSoup',
  dish: 'pumpkinSoup',
  minWidth: 12,
  minHeight: 9,
  needs: ['pass2', 'sandwich'],
  cmds: [place('stove', 10, 2, 3), place('pantry', 11, 2, 3, 'pumpkin'), ...throttle(Math.min(interval, PUMPKIN_INTERVAL), [[11, 2]])],
})
const PUMPKIN_PANTRY = { x: 11, y: 2 } as const

/**
 * Lemonade line (drinks pack) on the free north side of the second pass (9,2): lemon pantry (11,1) facing west, belt (10,1),
 * blender (9,1) facing south straight into the pass. Rows y = 0 and 1 at x >= 8 are used by no other project.
 */
/** Lemon pantry interval: at 20 the line makes about 60 drinks a day for about 10 to 20 buyers (the allowed intervals are 10, 20, 40 and 80) and the rest is wasted. */
const LEMONADE_INTERVAL = 40
const LEMONADE: Project = {
  id: 'lemonade',
  dish: 'lemonade',
  minWidth: 12,
  minHeight: 9,
  needs: ['pass2', 'sandwich'],
  cmds: [place('pantry', 11, 1, 3, 'lemon'), place('belt', 10, 1, 3), place('blender', 9, 1, 2), ...throttle(LEMONADE_INTERVAL, [[11, 1]])],
}

/**
 * Pizza line (oven pack) east of the second fryer column, on the 14x11 grid (needs pass2: its output belt (10,3) side-loads the pass
 * belt (9,3) that the second fryer line also uses; a build that finds the belt placed skips it). A 3-input assembler has only 2 free
 * input faces on the 12x9 grid, so the cheese pantry sits on the east side (12,4) and the grid is bought.
 * Inputs: back (10,5) = oven (dough pantry (10,7) -> chopper (10,6) -> oven bakes the crust); second tile (11,4) = tomato chopper (11,5)
 * from the south (pantry (11,6)) and the cheese pantry (12,4) from the east.
 */
const PIZZA_INTERVAL = 40
const PIZZA_PANTRIES: [number, number][] = [[10, 7], [11, 6], [12, 4]]
const PIZZA: Project = {
  id: 'pizza',
  dish: 'pizza',
  minWidth: 13,
  minHeight: 10,
  needs: ['pass2', 'sandwich'],
  cmds: [
    place('belt', 9, 3, 0),
    place('belt', 10, 3, 3),
    place('assembler', 10, 4, 0),
    recipeAt(10, 4, 'pizza'),
    place('oven', 10, 5, 0),
    place('chopper', 10, 6, 0),
    place('pantry', 10, 7, 0, 'dough'),
    place('chopper', 11, 5, 0),
    place('pantry', 11, 6, 0, 'tomato'),
    place('pantry', 12, 4, 3, 'cheese'),
    ...throttle(PIZZA_INTERVAL, PIZZA_PANTRIES),
  ],
}

/**
 * Ice cream line (dessert pack) on the free top row east of the salad line (x >= 8, y = 0: nothing else uses it): milk pantry (11,0) facing
 * west, freezer (10,0) facing west, belts (9,0) and (8,0) west into the salad line's corner (7,0). The corner belt is swapped for a
 * merger there, so both lines take turns: side-loading a belt, the ice cream waited behind the salad and melted on (8,0). 12x9 grid.
 */
const DESSERT_INTERVAL = 80
const DESSERT: Project = {
  id: 'dessert',
  dish: 'iceCream',
  minWidth: 12,
  minHeight: 9,
  needs: ['sandwich'],
  cmds: [place('pantry', 11, 0, 3, 'milk'), place('freezer', 10, 0, 3), place('belt', 9, 0, 3), place('belt', 8, 0, 3), { type: 'remove', x: 7, y: 0 }, place('merger', 7, 0, 2), ...throttle(DESSERT_INTERVAL, [[11, 0]])],
}

/** Pantry intervals of the pasta lines: one dough pantry feeds both dishes, so it runs twice as fast as each topping. */
const PASTA_DOUGH_INTERVAL = 40
const PASTA_TOPPING_INTERVAL = 80
const PASTA_DOUGH_PANTRY: [number, number] = [11, 10]
const PASTA_TOMATO_PANTRY: [number, number] = [11, 6]
const PASTA_CHEESE_PANTRY: [number, number] = [13, 5]

/** Spaghetti and the shared pasta supply (header), east of the second fryer column on the 14x11 grid. */
const SPAGHETTI: Project = {
  id: 'spaghetti',
  dish: 'spaghetti',
  minWidth: 14,
  minHeight: 11,
  needs: ['pass2', 'sandwich'],
  cmds: [
    place('belt', 9, 3, 0),
    place('merger', 10, 3, 3),
    place('assembler', 10, 4, 0),
    recipeAt(10, 4, 'spaghetti'),
    place('belt', 10, 5, 0),
    place('belt', 10, 6, 0),
    place('belt', 10, 7, 0),
    place('splitter', 11, 7, 0),
    place('boiler', 11, 8, 0),
    place('chopper', 11, 9, 0),
    place('pantry', ...PASTA_DOUGH_PANTRY, 0, 'dough'),
    place('chopper', 11, 5, 0),
    place('pantry', ...PASTA_TOMATO_PANTRY, 0, 'tomato'),
    ...throttle(PASTA_DOUGH_INTERVAL, [PASTA_DOUGH_PANTRY]),
    ...throttle(PASTA_TOPPING_INTERVAL, [PASTA_TOMATO_PANTRY]),
  ],
}
/** Mac and cheese: the second assembler, fed by the splitter's right side. */
const MAC: Project = {
  id: 'macAndCheese',
  dish: 'macAndCheese',
  minWidth: 14,
  minHeight: 11,
  needs: ['spaghetti'],
  cmds: [
    place('belt', 11, 3, 3),
    place('belt', 12, 3, 3),
    place('assembler', 12, 4, 0),
    recipeAt(12, 4, 'macAndCheese'),
    place('belt', 12, 5, 0),
    place('belt', 12, 6, 0),
    place('belt', 12, 7, 0),
    place('pantry', ...PASTA_CHEESE_PANTRY, 0, 'cheese'),
    ...throttle(PASTA_TOPPING_INTERVAL, [PASTA_CHEESE_PANTRY]),
  ],
}

/** Pantry intervals of the sushi lines: one rice pantry feeds both dishes, so it runs twice as fast as each topping. */
const SUSHI_RICE_INTERVAL = 40
const SUSHI_TOPPING_INTERVAL = 80
const SUSHI_RICE_PANTRY: [number, number] = [11, 10]
const SUSHI_FISH_PANTRY: [number, number] = [11, 6]
const SUSHI_CUCUMBER_PANTRY: [number, number] = [13, 6]

/** Fish sushi and the shared cooked rice supply (header), east of the second fryer column on the 14x11 grid. */
const FISH_SUSHI: Project = {
  id: 'fishSushi',
  dish: 'fishSushi',
  minWidth: 14,
  minHeight: 11,
  needs: ['pass2', 'sandwich'],
  cmds: [
    place('belt', 9, 3, 0),
    place('merger', 10, 3, 3),
    place('assembler', 10, 4, 0),
    recipeAt(10, 4, 'fishSushi'),
    place('belt', 10, 5, 0),
    place('belt', 10, 6, 0),
    place('belt', 10, 7, 0),
    place('splitter', 11, 7, 0),
    place('stove', 11, 8, 0),
    place('belt', 11, 9, 0),
    place('pantry', ...SUSHI_RICE_PANTRY, 0, 'rice'),
    place('chopper', 11, 5, 0),
    place('pantry', ...SUSHI_FISH_PANTRY, 0, 'fish'),
    ...throttle(SUSHI_RICE_INTERVAL, [SUSHI_RICE_PANTRY]),
    ...throttle(SUSHI_TOPPING_INTERVAL, [SUSHI_FISH_PANTRY]),
  ],
}
/** Cucumber roll: the second assembler, fed by the splitter's right side. */
const CUCUMBER_ROLL: Project = {
  id: 'cucumberRoll',
  dish: 'cucumberRoll',
  minWidth: 14,
  minHeight: 11,
  needs: ['fishSushi'],
  cmds: [
    place('belt', 11, 3, 3),
    place('belt', 12, 3, 3),
    place('assembler', 12, 4, 0),
    recipeAt(12, 4, 'cucumberRoll'),
    place('belt', 12, 5, 0),
    place('belt', 12, 6, 0),
    place('belt', 12, 7, 0),
    place('chopper', 13, 5, 0),
    place('pantry', ...SUSHI_CUCUMBER_PANTRY, 0, 'cucumber'),
    ...throttle(SUSHI_TOPPING_INTERVAL, [SUSHI_CUCUMBER_PANTRY]),
  ],
}

/** Every build project of the script with its default arguments, for the tile-collision test. */
export function projectList(): Project[] {
  return [...priority(80), PASS2, fries2(80, true), pumpkin(80), LEMONADE, PIZZA, SPAGHETTI, MAC, FISH_SUSHI, CUCUMBER_ROLL, DESSERT]
}

/** Pantry interval of a slowed line on the day its dish trends. */
const TREND_INTERVAL = 40
/** Pantry interval of an accepted catering order's slowed line for the day (the fastest the pantry goes). */
const CATERING_INTERVAL = PANTRY_DEFAULT_INTERVAL

/**
 * Dishes whose line never made enough surplus for an order (measured, 20 journey seeds, catering plan): the rice bowl line
 * is bound by its stove, not its pantries (6 of 28 orders done even with pantries at 20), the pumpkin soup line is a single
 * small line (1 of 5). Their offers are declined.
 */
/** Cents of test-day profit below which the catering player waits a day before opening a branch (the median is about 38,000). */
const BRANCH_MIN_EXPECTED = 25000
/** `fourthBranch`: most days played after the chain end screen, and nights of the 4th branch after which the player stops. */
const FOURTH_BRANCH_EXTRA_DAYS = 12
const FOURTH_BRANCH_NIGHTS = 5

const CATERING_DECLINED_DISHES = ['riceBowl', 'pumpkinSoup']

/** Can the line of `dish` fill a catering order today? No when it is a known weak line or one of its pantries is paused. */
function canCater(run: Run, dish: string): boolean {
  if (CATERING_DECLINED_DISHES.includes(dish)) return false
  const line = SLOWED_LINES.find((l) => l.dish === dish)
  if (line === undefined) return true
  return line.pantries.every(([x, y]) => pantryAt(run.state, x, y)?.paused !== true)
}
/** The slowed lines, by the dish a trend asks for. */
const SLOWED_LINES: { dish: string; project: string; pantries: [number, number][] }[] = [
  { dish: 'riceBowl', project: 'riceBowl', pantries: [[0, 4], [0, 5]] },
  { dish: 'sandwich', project: 'sandwich', pantries: [[0, 6], [0, 7], [0, 8]] },
  { dish: 'fries', project: 'fries2', pantries: [[9, 7]] },
]

/** Restaurant upgrades in the order the player buys them. */
const UPGRADE_ORDER = ['tables', 'sign', 'music', 'plates']

type DiningGroup = { waiters: number; pieces: ['table' | 'plant', number, number][] }
const cosyTables = (xs: number[]): DiningGroup['pieces'] => xs.flatMap((x): DiningGroup['pieces'] => [['table', x, 2], ['plant', x, 3]])
const plainTables = (xs: number[]): DiningGroup['pieces'] => xs.map((x) => ['table', x, 0])
/** One group a waiter, cosy tables first (header). */
const DINING_GROUPS: DiningGroup[] = [
  { waiters: 1, pieces: cosyTables([0, 1, 2, 3]) },
  { waiters: 2, pieces: [...cosyTables([4, 5]), ...plainTables([0, 1])] },
  { waiters: 3, pieces: plainTables([2, 3, 4, 5]) },
]

/** Stall lines in strict priority order, then the restaurant line. */
const priority = (interval: number): Project[] => [FRIES, SALAD, SOUP, rice(interval), sandwich(interval)]
const MENU_ORDER = ['fries', 'salad', 'soup', 'riceBowl', 'sandwich']

/** The fries fryer of the first line (FRIES project) and its facing. */
const FRYER_POS = { x: 4, y: 2 } as const

const BASE_RESERVE = 2000
const CAUTIOUS_RESERVE = 8000

/** Cents a project costs now: expansions still needed, the recipe unlock and every placed building. */
function projectCost(state: GameState, defs: Defs, p: Project): number | null {
  let cost = 0
  let w = state.width
  let h = state.height
  let step = state.expansion
  while (w < p.minWidth || h < p.minHeight) {
    const next = defs.expansions?.[step]
    if (next === undefined) return null
    if (next.requiresTier === 'restaurant' && state.tier !== 'restaurant') return null
    cost += next.cost
    w = next.width
    h = next.height
    step += 1
  }
  if (p.dish !== null && !state.unlocked.includes(p.dish)) cost += defs.dishes[p.dish].unlockCost
  for (const c of p.cmds) if (c.type === 'place') cost += placeCost(defs, c)
  return cost
}

type Run = { state: GameState; defs: Defs; failures: string[] }

function send(run: Run, cmd: Command, why: string): boolean {
  const out = applyCommand(run.state, run.defs, cmd)
  if (out.result.ok) {
    run.state = out.state
    return true
  }
  const where = 'x' in cmd && 'y' in cmd ? ` at (${cmd.x},${cmd.y})` : ''
  const kind = 'kind' in cmd ? ` ${cmd.kind}` : ''
  run.failures.push(`day ${run.state.day}: ${why}: ${cmd.type}${kind}${where} rejected: ${out.result.reason}`)
  return false
}

/** A place command whose building of that kind already stands at its tile (a franchise starter kitchen). */
function placed(state: GameState, cmd: Command): boolean {
  if (cmd.type !== 'place') return false
  const id = buildingAt(state, cmd.x, cmd.y)
  return id !== null && state.buildings[id]?.kind === cmd.kind
}

function buildProject(run: Run, p: Project, bought: string[]): boolean {
  while (run.state.width < p.minWidth || run.state.height < p.minHeight) {
    if (!send(run, { type: 'buyExpansion' }, p.id)) return false
    bought.push(`grid ${run.state.width}x${run.state.height}`)
  }
  if (p.dish !== null && !run.state.unlocked.includes(p.dish)) {
    if (!send(run, { type: 'unlockRecipe', dish: p.dish }, p.id)) return false
  }
  for (const c of p.cmds) if (!placed(run.state, c) && !send(run, c, p.id)) return false
  bought.push(p.id)
  return true
}

/** Sell the base fryer of the fries line and place a pro fryer in its tile (same facing, nothing else changes). */
function swapToProFryer(run: Run): boolean {
  const id = buildingAt(run.state, FRYER_POS.x, FRYER_POS.y)
  const old = id === null ? undefined : run.state.buildings[id]
  if (old === undefined || old.kind !== 'fryer' || old.pro === true) return false
  const dir = old.dir
  if (!send(run, { type: 'remove', x: FRYER_POS.x, y: FRYER_POS.y }, 'pro fryer')) return false
  return send(run, { type: 'place', kind: 'fryer', x: FRYER_POS.x, y: FRYER_POS.y, dir, config: { pro: true } }, 'pro fryer')
}

function pantryAt(state: GameState, x: number, y: number) {
  const id = buildingAt(state, x, y)
  const b = id === null ? undefined : state.buildings[id]
  return b?.kind === 'pantry' ? b : undefined
}

/** Run the slowed line of today's trend dish faster, and the other slowed lines at their usual interval. */
function followTrend(run: Run, built: Set<string>, shared: number, plain = false): void {
  if (shared <= TREND_INTERVAL) return
  const trend = plain ? undefined : currentTrend(run.state, run.defs)
  const cateringDish = plain ? undefined : run.state.catering?.dish // an accepted order is supplied at CATERING_INTERVAL (undefined without one)
  const cateringDish2 = plain ? undefined : run.state.catering?.second?.dish // the second line of a two-dish order too
  for (const line of SLOWED_LINES) {
    if (!built.has(line.project)) continue
    const interval = cateringDish === line.dish || cateringDish2 === line.dish ? CATERING_INTERVAL : trend === line.dish ? TREND_INTERVAL : shared
    for (const [x, y] of line.pantries) {
      const b = pantryAt(run.state, x, y)
      if (b !== undefined && b.interval !== interval) send(run, { type: 'configure', x, y, interval }, 'trend')
    }
  }
}

/** The pumpkin pantry runs in autumn only (out of season nobody orders the soup). */
function seasonPantry(run: Run): void {
  const b = pantryAt(run.state, PUMPKIN_PANTRY.x, PUMPKIN_PANTRY.y)
  if (b === undefined) return
  const paused = currentSeason(run.state, run.defs)?.id !== 'autumn'
  if ((b.paused === true) !== paused) send(run, { type: 'configure', x: PUMPKIN_PANTRY.x, y: PUMPKIN_PANTRY.y, paused }, 'season')
}

/** Pizza's three pantries run while pizza is on the menu and are paused while it is not (autumn, when the pumpkin soup keeps the 6th slot). */
function pizzaPantries(run: Run, built: Set<string>, forSoup: boolean): void {
  if (!built.has('pizza')) return
  if (forSoup) {
    const soup = pantryAt(run.state, 0, 3)
    if (soup !== undefined && soup.paused !== true) send(run, { type: 'configure', x: 0, y: 3, paused: true }, 'season')
  }
  const paused = !run.state.menu.some((m) => m.dish === 'pizza')
  for (const [x, y] of PIZZA_PANTRIES) {
    const b = pantryAt(run.state, x, y)
    if (b !== undefined && (b.paused === true) !== paused) send(run, { type: 'configure', x, y, paused }, 'season')
  }
}

/** Pasta pantries run while their dish is on the menu; the soup pantry stays paused once both pasta dishes are built. */
function pastaPantries(run: Run, built: Set<string>): void {
  if (!built.has('spaghetti')) return
  if (built.has('macAndCheese')) {
    const soup = pantryAt(run.state, 0, 3)
    if (soup !== undefined && soup.paused !== true) send(run, { type: 'configure', x: 0, y: 3, paused: true }, 'season')
  }
  const on = (dish: string): boolean => run.state.menu.some((m) => m.dish === dish)
  const wanted: [[number, number], boolean][] = [
    [PASTA_DOUGH_PANTRY, on('spaghetti') || on('macAndCheese')],
    [PASTA_TOMATO_PANTRY, on('spaghetti')],
    [PASTA_CHEESE_PANTRY, on('macAndCheese')],
  ]
  for (const [[x, y], running] of wanted) {
    const b = pantryAt(run.state, x, y)
    if (b !== undefined && (b.paused === true) === running) send(run, { type: 'configure', x, y, paused: !running }, 'season')
  }
}

/** Sushi pantries run while their dish is on the menu; the soup pantry stays paused once both sushi dishes are built. */
function sushiPantries(run: Run, built: Set<string>): void {
  if (!built.has('fishSushi')) return
  if (built.has('cucumberRoll')) {
    const soup = pantryAt(run.state, 0, 3)
    if (soup !== undefined && soup.paused !== true) send(run, { type: 'configure', x: 0, y: 3, paused: true }, 'season')
  }
  const on = (dish: string): boolean => run.state.menu.some((m) => m.dish === dish)
  const wanted: [[number, number], boolean][] = [
    [SUSHI_RICE_PANTRY, on('fishSushi') || on('cucumberRoll')],
    [SUSHI_FISH_PANTRY, on('fishSushi')],
    [SUSHI_CUCUMBER_PANTRY, on('cucumberRoll')],
  ]
  for (const [[x, y], running] of wanted) {
    const b = pantryAt(run.state, x, y)
    if (b !== undefined && (b.paused === true) === running) send(run, { type: 'configure', x, y, paused: !running }, 'season')
  }
}

function syncMenu(run: Run, built: Set<string>, forSoup: boolean): void {
  const cap = run.state.tier === 'restaurant' ? 6 : 4
  const autumn = currentSeason(run.state, run.defs)?.id === 'autumn'
  // Pizza comes last: it takes the 6th slot outside autumn; in autumn the pumpkin soup (when built) is ahead of it and keeps the slot.
  const base = (forSoup && built.has('pizza')) || built.has('macAndCheese') || built.has('cucumberRoll') ? MENU_ORDER.filter((d) => d !== 'soup') : MENU_ORDER
  // Pasta (never with pizza) comes last too: spaghetti before mac and cheese. So does sushi (with neither): fish sushi before the cucumber roll.
  const last = ['pizza', 'spaghetti', 'macAndCheese', 'fishSushi', 'cucumberRoll']
  const order = autumn ? [...base, 'pumpkinSoup', ...last] : [...base, ...last]
  const want = order.filter((d) => built.has(d)).slice(0, cap)
  // Drinks have their own menu cap (2) and come after the dishes.
  if (built.has('lemonade')) want.push('lemonade')
  // The dessert has its own cap (1) and comes last.
  if (built.has('dessert')) want.push('iceCream')
  const have = run.state.menu.map((m) => m.dish)
  if (want.length === have.length && want.every((d, i) => d === have[i])) return
  send(run, { type: 'setMenu', dishes: want }, 'menu')
}

/** Chain policy (see the header): open when the reserve is kept, refit when the kitchen gained value. */
function branchPolicy(run: Run, bought: string[], reserve: number, branchDay: (number | null)[], minExpected = 0): void {
  const { defs } = run
  if (openBranchProblem(run.state, defs) === null && run.state.money - openBranchCost(run.state, defs) >= reserve) {
    const out = applyCommand(run.state, defs, { type: 'openBranch' })
    // A branch keeps the test-day result of the day it opens on (its ratings snapshot): wait for a better day when it is poor.
    const expected = out.state.branches?.[out.state.branches.length - 1]?.expected.profit ?? 0
    if (out.result.ok && expected >= minExpected) {
      run.state = out.state
      const n = run.state.branches?.length ?? 0
      branchDay[n - 1] ??= run.state.day
      bought.push(`branch${n}`)
    } else if (!out.result.ok && out.result.reason !== 'branch would lose money') {
      run.failures.push(`day ${run.state.day}: openBranch rejected: ${out.result.reason}`)
    }
  }
  for (const b of [...(run.state.branches ?? [])]) {
    const bp = branchBlueprintOf(run.state, defs)
    if (sameBlueprint(bp, b.blueprint) || bp.value <= b.blueprint.value) continue
    if (refitProblem(run.state, defs, b.id) !== null) continue
    if (run.state.money - refitCost(run.state, defs, b) < reserve) continue
    const out = applyCommand(run.state, defs, { type: 'refitBranch', id: b.id })
    if (out.result.ok) {
      run.state = out.state
      bought.push(`refit${b.id}`)
    } else if (out.result.reason !== 'branch would lose money') {
      run.failures.push(`day ${run.state.day}: refitBranch ${b.id} rejected: ${out.result.reason}`)
    }
  }
}

/** Managers policy (see the header). */
function managerPolicy(run: Run, bought: string[], reserve: number): void {
  const { defs } = run
  for (const { id } of [...(run.state.branches ?? [])]) {
    const before = run.state.branches?.find((b) => b.id === id)
    if (before === undefined || before.manager === true || run.state.money < reserve) continue
    if (!send(run, { type: 'setManager', id, hired: true }, 'manager')) continue
    bought.push(`manager${id}`)
    const area = defs.branchAreas?.find((a) => a.id === before.areaId)
    if (area === undefined || run.state.money - BRANCH_MENU_FEE < reserve) continue
    let best: { percent: (typeof BRANCH_MENU_PRICE_PERCENTS)[number]; profit: number } = { percent: 100, profit: -Infinity }
    for (const percent of BRANCH_MENU_PRICE_PERCENTS) {
      const { profit } = testBranch(run.state, defs, before.blueprint, area, id, { off: [], pricePercent: percent })
      if (profit > best.profit || (profit === best.profit && percent === 100)) best = { percent, profit }
    }
    if (best.percent === 100) continue
    const out = applyCommand(run.state, defs, { type: 'setBranchMenu', id, off: [], pricePercent: best.percent })
    if (out.result.ok) {
      run.state = out.state
      bought.push(`menu${id}:${best.percent}`)
    } else if (out.result.reason !== 'branch would lose money') {
      run.failures.push(`day ${run.state.day}: setBranchMenu ${id} rejected: ${out.result.reason}`)
    }
  }
}

/** `away`: a full absence is collected on every day whose number is a multiple of this. */
const AWAY_EVERY_DAYS = 5

/** The sushi figures of one finished day (see DayLog.sushi). */
function sushiLog(d: DayStats): NonNullable<DayLog['sushi']> {
  const inService = (ids: string[]): number => ids.reduce((sum, id) => sum + (d.spoiledByItem[id] ?? 0) - (d.overnightByItem[id] ?? 0), 0)
  const dishes = ['fishSushi', 'cucumberRoll']
  return {
    fishSushi: d.byDish['fishSushi']?.served ?? 0,
    cucumberRoll: d.byDish['cucumberRoll']?.served ?? 0,
    sales: dishes.reduce((sum, id) => sum + (d.byDish[id]?.sales ?? 0), 0),
    spoiled: inService(dishes),
    spoiledOnPass: dishes.reduce((sum, id) => sum + (d.shelfByItem?.[id] ?? 0), 0),
    leftAtClose: dishes.reduce((sum, id) => sum + (d.overnightByItem[id] ?? 0), 0),
    ingredients: inService(['fish', 'slicedFish', 'cucumber', 'slicedCucumber']),
  }
}

/** The regulars' figures of one finished day (see DayLog.regulars); `count` is the number after the night. */
function regularsLog(d: DayStats, count: number): DayLog['regulars'] {
  const visits = d.regulars ?? []
  if (count === 0 && visits.length === 0) return null
  return {
    count,
    served: visits.filter((v) => v.result === 'happy' || v.result === 'unhappy').length,
    lost: visits.filter((v) => v.result === 'lost').length,
    home: visits.filter((v) => v.result === 'home').length,
    left: visits.filter((v) => v.hearts === 0).length,
    joined: d.regularJoined === undefined ? 0 : 1,
    tips: visits.reduce((sum, v) => sum + v.tip, 0),
    streak: d.regularStreak ?? 0,
  }
}

export function runJourney(defs: Defs, seed: string, opts: PlayerOptions = {}): JourneyResult {
  const cautious = opts.cautious === true
  const maxDays = opts.maxDays ?? 40
  const PRIORITY = priority(opts.sharedInterval ?? 80)
  const usePass2 = opts.pass2 !== false
  const usePro = opts.pro !== false
  const useDrinks = opts.drinks === true
  const useCatering = opts.catering === true
  const usePizza = opts.pizza === true && usePass2
  const useDessert = opts.dessert === true
  const usePasta = opts.pasta === true && usePass2 && !usePizza
  const useSushi = opts.sushi === true && usePass2 && !usePizza && !usePasta
  const forSoup = usePizza && opts.pizzaForSoup === true
  let proFryer = false
  let proFryerDay: number | null = null
  const FRIES2 = fries2(opts.sharedInterval ?? 80, usePass2)
  const PUMPKIN = pumpkin(opts.sharedInterval ?? 80)
  const useTrend = opts.trendSupply !== false
  const useSeasonal = opts.seasonal !== false
  const run: Run = { state: createRun(defs, seed, opts.meta), defs, failures: [] }
  if (opts.startLayout !== undefined && opts.meta === undefined) {
    const commands = LAYOUTS[opts.startLayout]
    const setup = LAYOUT_SETUP[opts.startLayout]
    if (commands === undefined) throw new Error(`unknown start layout ${JSON.stringify(opts.startLayout)}`)
    if (setup?.tier !== undefined) throw new Error(`start layout ${opts.startLayout} sets the tier (stall layouts only)`)
    const cash = run.state.money
    const out = applyLayout(run.state, defs, commands, { unlock: setup?.unlock, menu: setup?.menu, money: 1_000_000 })
    run.state = { ...out.state, money: cash }
    for (const r of out.rejected) run.failures.push(`start layout ${opts.startLayout}: ${r}`)
  }
  const built = new Set<string>()
  const failedProjects = new Set<string>()
  // A starter kitchen (franchise perk) arrives with whole lines built: those projects count as built and cost nothing.
  for (const p of PRIORITY) {
    const places = p.cmds.filter((c) => c.type === 'place')
    if (places.length > 0 && places.every((c) => placed(run.state, c)) && (p.dish === null || run.state.unlocked.includes(p.dish))) built.add(p.id)
  }
  const goalDay: Record<string, number | null> = {}
  for (const g of defs.goals ?? []) goalDay[g.id] = null
  const days: DayLog[] = []
  let upgradeDay: number | null = null
  let restaurantSpent = 0
  let wonDay: number | null = null
  let chainDay: number | null = null
  let branchSpent = 0
  const branchDay: (number | null)[] = [null, null, null]
  const chain = opts.chain === true
  let friesPatience = 0
  let friesMade = 0
  const secondFryer = opts.secondFryer ?? 'auto'
  let lastFriesPatience = 0

  const noteGoals = (): void => {
    for (const id of run.state.goalsDone) if (goalDay[id] === null || goalDay[id] === undefined) goalDay[id] = run.state.day
  }
  const reserveNow = (): number => {
    const base = cautious ? CAUTIOUS_RESERVE : BASE_RESERVE
    const saving = run.state.tier === 'stall' && allGoalsDone(run.state, defs, 'stall') ? UPGRADE_COST : 0
    return base + saving
  }
  const tryBuild = (p: Project, bought: string[]): 'built' | 'wait' | 'skip' => {
    if (built.has(p.id) || failedProjects.has(p.id)) return 'skip'
    if (!p.needs.every((n) => built.has(n))) return 'skip'
    const cost = projectCost(run.state, defs, p)
    if (cost === null) return 'wait'
    if (run.state.money - cost < reserveNow()) return 'wait'
    if (buildProject(run, p, bought)) {
      built.add(p.id)
      return 'built'
    }
    failedProjects.add(p.id)
    return 'skip'
  }

  for (let i = 0; i < maxDays; i += 1) {
    const bought: string[] = []
    let spent = false
    let away = 0
    if (opts.away === true && run.state.day % AWAY_EVERY_DAYS === 0) {
      const pay = awayPay(run.state, AWAY_SHIFT_CAP).total
      if (pay > 0 && send(run, { type: 'collectAway', shifts: AWAY_SHIFT_CAP }, 'away')) away = pay
    }
    let moneyBefore = run.state.money
    // Upgrade first, as soon as it is allowed (cautious: with a margin).
    if (run.state.tier === 'stall' && upgradeProblem(run.state, defs) === null) {
      if (!cautious || run.state.money >= UPGRADE_COST + CAUTIOUS_RESERVE) {
        if (send(run, { type: 'upgradeTier' }, 'upgrade')) {
          bought.push('upgrade')
          upgradeDay = run.state.day
          spent = true
          moneyBefore = run.state.money // the tier fee is not counted as restaurant spending
        }
      }
    }
    // Second fryer when fries customers gave up yesterday (restaurant tier).
    // Pro fryer first (net cost: the pro price minus the 100% refund of the base fryer); the second line only
    // follows when fries customers still gave up after the pro fryer was in place (an earlier day).
    const proBeforeToday = proFryer
    if (usePro && !proFryer && run.state.tier === 'restaurant' && lastFriesPatience >= 2 && !(cautious && spent)) {
      const proCost = defs.buildings.fryer.pro?.cost ?? 0
      if (run.state.money - (proCost - defs.buildings.fryer.cost) >= reserveNow() && swapToProFryer(run)) {
        proFryer = true
        spent = true
        bought.push('pro:fryer')
        proFryerDay ??= run.state.day
      }
    }
    const wantFryer2 =
      secondFryer === 'always' || (secondFryer === 'auto' && lastFriesPatience >= 2 && (!usePro || proBeforeToday))
    if (run.state.tier === 'restaurant' && wantFryer2 && !(cautious && spent)) {
      if (usePass2 && tryBuild(PASS2, bought) === 'built') spent = true
      if (tryBuild(FRIES2, bought) === 'built') spent = true
    }
    for (const p of PRIORITY) {
      if (cautious && spent) break
      const r = tryBuild(p, bought)
      if (r === 'built') spent = true
      if (r === 'wait') break
    }
    // Restaurant upgrades, once every dish line is built and the reserve is kept.
    if (opts.upgrades !== false && run.state.tier === 'restaurant' && PRIORITY.every((p) => built.has(p.id) || failedProjects.has(p.id))) {
      for (const id of UPGRADE_ORDER) {
        if (run.state.upgrades?.includes(id) === true) continue
        if (cautious && spent) break
        const cost = defs.upgrades?.find((u) => u.id === id)?.cost
        if (cost === undefined || run.state.money - cost < reserveNow()) break
        if (!send(run, { type: 'buyUpgrade', id }, 'upgrade')) break
        bought.push(`upgrade:${id}`)
        spent = true
      }
    }
    if (
      opts.dining === true &&
      run.state.tier === 'restaurant' &&
      (opts.upgrades === false || UPGRADE_ORDER.every((id) => run.state.upgrades?.includes(id) === true))
    ) {
      for (const group of DINING_GROUPS) {
        if ((run.state.dining?.waiters ?? 0) >= group.waiters) continue
        if (cautious && spent) break
        const cost = group.pieces.reduce((sum, [piece]) => sum + (defs.dining?.pieces[piece].cost ?? 0), 0)
        if (run.state.money - cost < reserveNow()) break
        if (!group.pieces.every(([piece, x, y]) => send(run, { type: 'placeDining', piece, x, y }, 'dining'))) break
        if (!send(run, { type: 'setWaiters', count: group.waiters }, 'dining')) break
        bought.push(`dining${group.waiters}`)
        spent = true
      }
    }
    if (useSeasonal && currentSeason(run.state, defs)?.id === 'autumn' && !(cautious && spent)) {
      // The soup needs the second pass; buy it now if the fries never did.
      if (usePass2 && built.has('sandwich') && tryBuild(PASS2, bought) === 'built') spent = true
      if (!(cautious && spent) && tryBuild(PUMPKIN, bought) === 'built') spent = true
    }
    // Drinks: the lemonade line needs a second line serving into the second pass (a drink sells with a dish from any pass).
    if (useDrinks && run.state.tier === 'restaurant' && (built.has('fries2') || built.has('pumpkinSoup')) && !(cautious && spent)) {
      if (tryBuild(LEMONADE, bought) === 'built') spent = true
    }
    // Pizza: the last project, once every dish line, the second pass and every restaurant upgrade is in place.
    if (
      usePizza &&
      run.state.tier === 'restaurant' &&
      PRIORITY.every((p) => built.has(p.id)) &&
      (opts.upgrades === false || UPGRADE_ORDER.every((id) => run.state.upgrades?.includes(id) === true)) &&
      !(cautious && spent)
    ) {
      if (tryBuild(PIZZA, bought) === 'built') spent = true
    }
    // Pasta (opt-in): the last dish lines, once every dish line, the second pass and every restaurant upgrade is in place.
    if (
      usePasta &&
      run.state.tier === 'restaurant' &&
      PRIORITY.every((p) => built.has(p.id)) &&
      (opts.upgrades === false || UPGRADE_ORDER.every((id) => run.state.upgrades?.includes(id) === true))
    ) {
      for (const p of [SPAGHETTI, MAC]) {
        if (cautious && spent) break
        if (tryBuild(p, bought) === 'built') spent = true
      }
    }
    // Sushi (opt-in): the last dish lines, on the same terms as pasta.
    if (
      useSushi &&
      run.state.tier === 'restaurant' &&
      PRIORITY.every((p) => built.has(p.id)) &&
      (opts.upgrades === false || UPGRADE_ORDER.every((id) => run.state.upgrades?.includes(id) === true))
    ) {
      for (const p of [FISH_SUSHI, CUCUMBER_ROLL]) {
        if (cautious && spent) break
        if (tryBuild(p, bought) === 'built') spent = true
      }
    }
    // Dessert (opt-in): the very last project, after pizza when pizza is on and after the lemonade line when drinks are on.
    if (
      useDessert &&
      run.state.tier === 'restaurant' &&
      PRIORITY.every((p) => built.has(p.id)) &&
      (opts.upgrades === false || UPGRADE_ORDER.every((id) => run.state.upgrades?.includes(id) === true)) &&
      (!usePizza || built.has('pizza')) &&
      (!usePasta || built.has('macAndCheese')) &&
      (!useSushi || built.has('cucumberRoll')) &&
      (!useDrinks || built.has('lemonade')) &&
      !(cautious && spent)
    ) {
      if (tryBuild(DESSERT, bought) === 'built') spent = true
    }
    seasonPantry(run)
    syncMenu(run, built, forSoup)
    pizzaPantries(run, built, forSoup)
    pastaPantries(run, built)
    sushiPantries(run, built)
    // Catering: accept an offer the dish line can fill (restaurant tier; the offer follows the menu, so this comes after syncMenu).
    const offer = useCatering ? cateringOffer(run.state, defs) : null
    // A two-dish order needs both lines able to fill it (GAME_DESIGN 6.5); either dish being a known weak line declines the offer.
    const cateringOffered = offer !== null && canCater(run, offer.dish) && (offer.second === undefined || canCater(run, offer.second.dish))
    const cateringDeclined = offer !== null && !cateringOffered
    if (cateringOffered) send(run, { type: 'setCatering', accept: true }, 'catering')
    // With catering the day's boosted pantry intervals are set AFTER the chain policy below: a branch blueprint copies the pantry
    // intervals (`branchBlueprintOf`), and a copy taken on a boosted day made the branch overproduce for good (journey-19-run2 branch 1).
    // Without catering the order is unchanged (byte-identical runs).
    if (useTrend) followTrend(run, built, opts.sharedInterval ?? 80, useCatering)
    noteGoals()
    let branchSpentToday = 0
    if (chain && run.state.won === true) {
      const money0 = run.state.money
      branchPolicy(run, bought, reserveNow(), branchDay, useCatering || (opts.fourthBranch === true && (run.state.branches?.length ?? 0) >= 3) ? BRANCH_MIN_EXPECTED : 0)
      if (opts.managers === true) managerPolicy(run, bought, reserveNow())
      branchSpentToday = money0 - run.state.money
      branchSpent += branchSpentToday
    }
    if (useTrend && useCatering) followTrend(run, built, opts.sharedInterval ?? 80)
    const spentToday = run.state.tier === 'restaurant' ? moneyBefore - run.state.money : 0
    restaurantSpent += spentToday

    const moneyStart = run.state.money
    const pumpkinPantry = pantryAt(run.state, PUMPKIN_PANTRY.x, PUMPKIN_PANTRY.y)
    const pumpkinPantryOn = pumpkinPantry === undefined ? null : pumpkinPantry.paused !== true
    if (!send(run, { type: 'openService' }, 'open')) break
    friesPatience = 0
    friesMade = 0
    let dessertSold = 0
    let dessertRevenue = 0
    const starve =
      opts.starveCritics === true && run.state.tier === 'restaurant' && criticDay(run.state.seed, run.state.day)
        ? { from: criticArrivalTick(run.state.seed, run.state.day) - STARVE_LEAD_TICKS, to: criticArrivalTick(run.state.seed, run.state.day) + STARVE_SPAN_TICKS }
        : undefined
    run.state = runServiceDay(run.state, defs, opts.pausePantries !== false, (events: SimEvent[]) => {
      for (const e of events) {
        if (e.type === 'customerLeft' && e.reason === 'patience' && e.dish === 'fries') friesPatience += 1
        if (e.type === 'stationDone' && e.output === 'fries') friesMade += 1
        if (e.type === 'addOnSold' && run.defs.dishes[e.dish]?.dessert === true) {
          dessertSold += 1
          dessertRevenue += e.price
        }
      }
    }, starve)
    const d = run.state.lastDay
    if (d === null || (run.state.phase !== 'summary' && run.state.phase !== 'won')) {
      run.failures.push(`day ${run.state.day}: did not finish`)
      break
    }
    lastFriesPatience = friesPatience
    noteGoals()
    const trend = currentTrend(run.state, defs, d.day)
    days.push({
      day: d.day,
      tier: run.state.tier,
      moneyStart,
      menuSize: run.state.menu.length,
      customers: d.customers,
      served: d.served,
      servedPct: d.customers === 0 ? 0 : Math.floor((d.served * 100) / d.customers),
      profit: profitOf(d),
      rep: reputationOf(run.state),
      lostPatience: d.lostPatience,
      lostNoMatch: d.lostNoMatch,
      lostFull: d.lostFull,
      friesPatience,
      friesMade,
      friesServed: d.byDish['fries']?.served ?? 0,
      trend,
      season: currentSeason(run.state, defs, d.day)?.id ?? null,
      trendServed: trend === null ? 0 : (d.byDish[trend]?.served ?? 0),
      sales: d.sales,
      ingredientCost: d.ingredientCost,
      rent: d.rent ?? 0,
      regulars: regularsLog(d, run.state.regulars?.length ?? 0),
      tips: d.tips ?? 0,
      wages: d.wages ?? 0,
      wasteSpoiled: d.wasteSpoiled,
      wasteOvernight: d.wasteOvernight,
      pumpkinPantryOn,
      pumpkinServed: run.state.menu.some((m) => m.dish === 'pumpkinSoup') ? (d.byDish['pumpkinSoup']?.served ?? 0) : null,
      pizza: run.state.menu.some((m) => m.dish === 'pizza') ? { served: d.byDish['pizza']?.served ?? 0, sales: d.byDish['pizza']?.sales ?? 0 } : null,
      pasta: run.state.menu.some((m) => m.dish === 'spaghetti' || m.dish === 'macAndCheese')
        ? {
            spaghetti: d.byDish['spaghetti']?.served ?? 0,
            macAndCheese: d.byDish['macAndCheese']?.served ?? 0,
            sales: (d.byDish['spaghetti']?.sales ?? 0) + (d.byDish['macAndCheese']?.sales ?? 0),
          }
        : null,
      sushi: run.state.menu.some((m) => m.dish === 'fishSushi' || m.dish === 'cucumberRoll') ? sushiLog(d) : null,
      dessert: run.state.menu.some((m) => run.defs.dishes[m.dish]?.dessert === true)
        ? {
            sold: dessertSold,
            revenue: dessertRevenue,
            melted: (d.spoiledByItem['iceCream'] ?? 0) - (d.overnightByItem['iceCream'] ?? 0),
            leftAtClose: d.overnightByItem['iceCream'] ?? 0,
          }
        : null,
      critic: d.critic === undefined ? null : { stars: d.critic.stars, served: d.critic.served },
      repAtStart: run.state.repAtDayStart,
      addOnsSold: d.addOnsSold ?? 0,
      addOnRevenue: d.addOnRevenue ?? 0,
      cateringOffered,
      cateringDeclined,
      catering: d.catering ?? null,
      away,
      bought,
      spent: spentToday,
      branchNets: (d.branches ?? []).map((b) => b.net),
      branchSpent: branchSpentToday,
    })
    if (run.state.money < 0) run.failures.push(`day ${d.day}: money is negative (${run.state.money})`)
    for (const m of run.state.menu) {
      const row = d.byDish[m.dish]
      if (d.customers >= 30 && run.defs.dishes[m.dish]?.addOn !== true && (row === undefined || row.served === 0)) run.failures.push(`day ${d.day}: ${m.dish} sold 0 (on the menu)`)
    }
    if (run.state.phase === 'won') {
      if (run.state.chainWon === true) {
        chainDay ??= d.day
        wonDay ??= d.day
        // Tier 2+ with `fourthBranch`: go on after the chain end screen until the 4th branch has played enough nights (or the extra days run out).
        const fourthNights = days.filter((x) => x.branchNets.length > 3).length
        if (!(opts.fourthBranch === true && prestigeOf(run.state) >= 2 && d.day - chainDay < FOURTH_BRANCH_EXTRA_DAYS && fourthNights < FOURTH_BRANCH_NIGHTS)) break
      }
      wonDay ??= d.day
      if (opts.continueAfterWin !== true && !chain) break
    }
    if (!send(run, { type: 'dismissSummary' }, 'dismiss')) break
    run.state = resumeAfterDay(run.state, defs)
  }
  return {
    seed: run.state.seed,
    days,
    goalDay,
    upgradeDay,
    proFryerDay,
    wonDay,
    chain,
    branchDay,
    chainDay,
    branchSpent,
    restaurantSpent,
    finalMoney: run.state.money,
    failures: run.failures,
    hash: stateHash(run.state),
    state: run.state,
  }
}
