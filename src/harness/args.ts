// Argument parsing for the harness CLI (plan Step 13). Pure: returns a result instead of
// exiting, so validation is unit-testable. cli.ts prints the error and exits with code 1.

import type { Defs } from '../sim/types.ts'
import type { MenuEntry } from './run.ts'

/** Layouts the journey player can start from: the script's first line is the fries line at the tutorial coordinates, so only layouts that contain it fit. */
export const START_LAYOUTS: readonly string[] = ['friesLine', 'friesSaladLine']

export const USAGE = [
  'usage: npm run sim -- --layout <name> --seed <text> --days <1-100> [--menu dish:cents,dish:cents] [--speedtest] [--no-pause]',
  '       npm run sim -- --journey [--seeds <1-200>] [--cautious] [--no-throttle] [--no-upgrades] [--no-pass2] [--no-pro] [--no-trend] [--no-seasonal] [--drinks] [--no-drinks] [--catering] [--no-catering] [--pizza] [--pizza-for-soup] [--no-pizza] [--pasta] [--no-pasta] [--sushi] [--no-sushi] [--dessert] [--no-dessert] [--away] [--dining] [--no-dining] [--managers] [--fryer auto|always|never] [--no-chain] [--start-layout <name>] [--starve-critics] [--max-days <1-100>] [--example <n>] [--no-pause] [--meta [--runs <2-5>] [--start-tier <1-8>] [--no-starterkit | --starterkit-only] [--rule <id>] [--no-prestige]] [--rule-compare] [--spend-compare]',
  '       npm run sim -- --list',
  '  --menu       dishes on the menu with prices in cents (fries:300,salad:450); default: the layout menu',
  '  --no-pause   pause all pantries for the last 400 ticks of each day and resume them next morning by default; this turns it off',
  '  --speedtest  also print ticks per second (wall-clock time, harness only)',
  '  --list       print layouts and dishes',
  '  --journey    scripted player from the empty start to the end screen over many seeds (stall, upgrade, restaurant goals)',
  '  --seeds      journey: number of seeds journey-1..journey-N (default 20)',
  '  --cautious   journey: slower to spend (one purchase a day, bigger cash reserve)',
  '  --no-throttle  journey: leave the pantries of the two lines sharing the east pass side at 20 ticks',
  '  --no-upgrades  journey: never buy the restaurant upgrades',
  '  --no-pass2   journey: the second fryer line joins the east pass side instead of using a second pass',
  '  --no-pro     journey: never swap the fries fryer for a pro fryer',
  '  --no-trend   journey: never speed up a slowed line on the day its dish trends',
  '  --no-seasonal  journey: never build the autumn pumpkin soup line',
  '  --drinks     journey: build the lemonade line at the second pass and list lemonade (drinks pack; the default since 2026-12-06, see the drinks plan)',
  '  --no-drinks  journey: no lemonade line (for comparisons)',
  '  --catering   journey: accept catering offers at the restaurant tier when the dish line can fill them (not the rice bowl or pumpkin soup), run that dish line at the fastest pantry interval that day, and wait to open a branch whose test day is poor (GAME_DESIGN 6.5; off by default, see the catering plan verdict)',
  '  --no-catering  journey: never accept a catering order (the default; byte-identical to runs before catering)',
  '  --pizza      journey: after every other line and upgrade, buy the 14x11 grid and build the pizza line (oven pack); pizza takes the 6th menu slot outside autumn',
  '  --pizza-for-soup  journey: like --pizza, but the soup leaves the menu all year (its pantry is paused) so pizza is on the menu in autumn too (measured variant, oven plan Step 5)',
  '  --pasta      journey: after every other line and upgrade, buy the 14x11 grid and build the boiler lines for spaghetti and mac and cheese (pasta line; not with --pizza; off by default)',
  '  --sushi      journey: after every other line and upgrade, buy the 14x11 grid and build the lines for fish sushi and the cucumber roll (sushi line; not with --pizza or --pasta; off by default)',
  '  --dessert    journey: after every other project (and pizza when on), build the freezer line and keep ice cream on the menu (dessert pack; off by default, see the dessert plan verdict)',
  '  --no-dessert journey: no dessert line (the default; byte-identical to runs before the dessert pack)',
  '  --no-pizza   journey: no pizza line (the default until the oven plan measurement decides; byte-identical to runs before the oven pack)',
  '  --away       journey: collect a full away absence (8 hours of pay) at the start of every 5th day (GAME_DESIGN 4; off by default)',
  '  --dining     journey: after the restaurant upgrades, furnish the dining room and hire waiters (GAME_DESIGN 6.7; off by default)',
  '  --no-dining  journey: no dining room (the default)',
  '  --managers   journey: hire a manager at each branch and keep the best local price level (GAME_DESIGN 8.1; off by default)',
  '  --fryer      journey: second fryer line at the restaurant tier: auto (default, when fries customers gave up), always, never',
  '  --no-chain   journey: stop at the restaurant end screen (default: keep playing, open branches, stop at the chain end screen)',
  '  --start-layout  journey: begin with this layout already built for free (friesLine or friesSaladLine); the script skips what it covers',
  '  --starve-critics  journey: stress test, pause the pantries around every critic visit so critics are served late or not at all',
  '  --max-days   journey: give up after this many days (default 60, or 40 with --no-chain)',
  '  --example    journey: per-day table for seed journey-<n> (default 1)',
  '  --meta       journey: franchise after run 1 (chain end screen), spend the points (first affordable perk level in the order starterKit, seedMoney, goodName, biggerStall; `--no-starterkit` drops the first), play run 2 on the next run seed; implies --journey and the chain',
  '  --runs       --meta: runs to play per seed, 2 to 5 (default 2)',
  '  --no-prestige  --meta: do not rank up (the default is to rank up to the next prestige tier after each franchise when the points allow it, before the perk spend, and to print each run\'s tier; with a first run worth about 38 points that is from run 3 or 4 on; runs 1 and 2 are the same either way)',
  '  --prestige   --meta: the default, accepted for clarity',
  '  --start-tier <1-8>  --meta: every run of every seed is played at prestige tier N from run 1 (the meta starts with that tier and a history entry at it, so ranking up stays valid); measurement only (GAME_DESIGN 8.2)',
  '  --fourth-branch  --meta: at prestige tier 2 and up, after the chain end screen keep playing (up to 12 days) and open the 4th branch when affordable and its test day clears the expected-profit floor (the chain end screen day does not move)',
  '  --no-starterkit  --meta: do not buy the starter kitchen perk (default: buy it first once a run has saved a kitchen, then seed money, good name, bigger stall)',
  '  --starterkit-only  --meta: buy only the starter kitchen perk (measures it on its own; the other points stay unspent)',
  '  --rule       --meta: from run 2 give this house rule free at its top level and switch it on, on top of the default spend (measurement only)',
  '  --rule-compare  run 1 once per seed, then run 2 without a rule, with each house rule and with Cold room + Night shelf; one row per variant (implies --journey; uses the --meta spend)',
  '  --spend-compare  run 1 once per seed, then run 2 on the same seed once per spend policy: the current one, the starter kitchen + each house rule bought (not free) alone, + the two cheapest rules, + the best pair; one row per policy and a verdict (implies --journey; runs on its own)',
].join('\n')

export const DAYS_MAX = 100
export const SEEDS_MAX = 200

export type FryerMode = 'auto' | 'always' | 'never'

export type CliOptions =
  | { mode: 'list' }
  | { mode: 'journey'; seeds: number; cautious: boolean; throttle: boolean; upgrades: boolean; pass2: boolean; pro: boolean; trend: boolean; seasonal: boolean; drinks: boolean; catering: boolean; pizza: boolean; pizzaForSoup: boolean; pasta: boolean; sushi: boolean; dessert: boolean; away: boolean; dining: boolean; managers: boolean; fryer: FryerMode; chain: boolean; maxDays: number; example: number; pause: boolean; meta: boolean; runs: number; prestige: boolean; startTier: number; fourthBranch: boolean; starterKit: boolean; kitOnly: boolean; rule: string | null; ruleCompare: boolean; spendCompare: boolean; startLayout: string | null; starveCritics: boolean }
  | { mode: 'run'; layout: string; seed: string; days: number; menu: MenuEntry[] | undefined; speedtest: boolean; pause: boolean }

export type ParseResult = { ok: true; options: CliOptions } | { ok: false; error: string }

const bad = (error: string): ParseResult => ({ ok: false, error })

export function parseMenu(text: string, defs: Defs): { ok: true; menu: MenuEntry[] } | { ok: false; error: string } {
  const menu: MenuEntry[] = []
  for (const part of text.split(',')) {
    const m = /^([A-Za-z0-9]+):(\d+)$/.exec(part)
    if (m === null) return { ok: false, error: `bad menu entry ${JSON.stringify(part)}: expected dish:cents, e.g. fries:300` }
    const dish = m[1]
    const cents = m[2]
    if (defs.dishes[dish] === undefined) {
      return { ok: false, error: `unknown dish ${JSON.stringify(dish)} (dishes: ${Object.keys(defs.dishes).join(', ')})` }
    }
    const price = Number(cents)
    if (!Number.isSafeInteger(price) || price <= 0) return { ok: false, error: `bad price for ${dish}: ${cents} (positive cents)` }
    if (menu.some((e) => e.dish === dish)) return { ok: false, error: `dish ${dish} listed twice` }
    menu.push({ dish, price })
  }
  return { ok: true, menu }
}

export function parseArgs(argv: readonly string[], defs: Defs, layouts: readonly string[]): ParseResult {
  let layout: string | undefined
  let seed: string | undefined
  let days: number | undefined
  let menu: MenuEntry[] | undefined
  let speedtest = false
  let list = false
  let journey = false
  let cautious = false
  let throttle = true
  let upgrades = true
  let pass2 = true
  let pro = true
  let trend = true
  let seasonal = true
  let drinks = true
  let catering = false
  let pizza = false
  let pizzaForSoup = false
  let pasta = false
  let sushi = false
  let dessert = false
  let away = false
  let dining = false
  let managers = false
  let pause = true
  let fryer: FryerMode = 'auto'
  let seeds = 20
  let maxDays: number | undefined
  let chain = true
  let example = 1
  let meta = false
  let runs = 2
  let prestigeFlag: boolean | null = null
  let startTier = 0
  let fourthBranch = false
  let starterKit = true
  let kitOnly = false
  let rule: string | null = null
  let ruleCompare = false
  let spendCompare = false
  let startLayout: string | null = null
  let starveCritics = false
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--list') list = true
    else if (arg === '--speedtest') speedtest = true
    else if (arg === '--journey') journey = true
    else if (arg === '--cautious') cautious = true
    else if (arg === '--no-throttle') throttle = false
    else if (arg === '--no-pause') pause = false
    else if (arg === '--no-upgrades') upgrades = false
    else if (arg === '--no-pass2') pass2 = false
    else if (arg === '--no-pro') pro = false
    else if (arg === '--no-trend') trend = false
    else if (arg === '--no-seasonal') seasonal = false
    else if (arg === '--drinks') drinks = true
    else if (arg === '--no-drinks') drinks = false
    else if (arg === '--catering') catering = true
    else if (arg === '--no-catering') catering = false
    else if (arg === '--pizza') pizza = true
    else if (arg === '--pasta') pasta = true
    else if (arg === '--no-pasta') pasta = false
    else if (arg === '--sushi') sushi = true
    else if (arg === '--no-sushi') sushi = false
    else if (arg === '--dessert') dessert = true
    else if (arg === '--no-dessert') dessert = false
    else if (arg === '--away') away = true
    else if (arg === '--dining') dining = true
    else if (arg === '--managers') managers = true
    else if (arg === '--no-dining') dining = false
    else if (arg === '--no-pizza') {
      pizza = false
      pizzaForSoup = false
    } else if (arg === '--pizza-for-soup') {
      pizza = true
      pizzaForSoup = true
    }
    else if (arg === '--no-chain') chain = false
    else if (arg === '--meta') meta = true
    else if (arg === '--prestige') prestigeFlag = true
    else if (arg === '--no-prestige') prestigeFlag = false
    else if (arg === '--fourth-branch') fourthBranch = true
    else if (arg === '--no-fourth-branch') fourthBranch = false
    else if (arg === '--no-starterkit') starterKit = false
    else if (arg === '--starterkit-only') kitOnly = true
    else if (arg === '--rule-compare') ruleCompare = true
    else if (arg === '--spend-compare') spendCompare = true
    else if (arg === '--starve-critics') starveCritics = true
    else if (arg === '--start-layout') {
      const value = argv[i + 1]
      const names = layouts.filter((n) => START_LAYOUTS.includes(n))
      if (value === undefined || !names.includes(value)) return bad(`--start-layout must be one of ${names.join(', ')}, received ${JSON.stringify(value)}`)
      i += 1
      startLayout = value
    } else if (arg === '--rule') {
      const value = argv[i + 1]
      const rules = (defs.perks ?? []).filter((p) => p.effect.rule !== undefined).map((p) => p.id)
      if (value === undefined || !rules.includes(value)) return bad(`--rule must be one of ${rules.join(', ')}, received ${JSON.stringify(value)}`)
      i += 1
      rule = value
    }
    else if (arg === '--fryer') {
      const value = argv[i + 1]
      if (value !== 'auto' && value !== 'always' && value !== 'never') return bad(`--fryer must be auto, always or never, received ${JSON.stringify(value)}`)
      i += 1
      fryer = value
    } else if (arg === '--seeds' || arg === '--max-days' || arg === '--example' || arg === '--runs') {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) return bad(`${arg} requires a value`)
      i += 1
      const min = arg === '--runs' ? 2 : 1
      const max = arg === '--seeds' ? SEEDS_MAX : arg === '--runs' ? 5 : DAYS_MAX
      if (!/^[1-9][0-9]*$/.test(value) || Number(value) > max || Number(value) < min) {
        return bad(`${arg} must be an integer from ${min} to ${max}, received ${JSON.stringify(value)}`)
      }
      if (arg === '--seeds') seeds = Number(value)
      else if (arg === '--max-days') maxDays = Number(value)
      else if (arg === '--runs') runs = Number(value)
      else example = Number(value)
    } else if (arg === '--start-tier') {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) return bad(`${arg} requires a value`)
      i += 1
      if (!/^[1-9]$/.test(value) || Number(value) > 8) return bad(`${arg} must be an integer from 1 to 8, received ${JSON.stringify(value)}`)
      startTier = Number(value)
    } else if (arg === '--layout' || arg === '--seed' || arg === '--days' || arg === '--menu') {
      const value = argv[i + 1]
      if (value === undefined || value.startsWith('--')) return bad(`${arg} requires a value`)
      i += 1
      if (arg === '--layout') {
        if (!layouts.includes(value)) return bad(`unknown layout ${JSON.stringify(value)} (layouts: ${layouts.join(', ')})`)
        layout = value
      } else if (arg === '--seed') {
        if (value.length === 0) return bad('--seed must not be empty')
        seed = value
      } else if (arg === '--days') {
        if (!/^[1-9][0-9]*$/.test(value) || Number(value) > DAYS_MAX) {
          return bad(`--days must be an integer from 1 to ${DAYS_MAX}, received ${JSON.stringify(value)}`)
        }
        days = Number(value)
      } else {
        const parsed = parseMenu(value, defs)
        if (!parsed.ok) return bad(parsed.error)
        menu = parsed.menu
      }
    } else {
      return bad(`unknown flag ${JSON.stringify(arg)}`)
    }
  }
  if (list) return { ok: true, options: { mode: 'list' } }
  if (rule !== null && !meta) return bad('--rule needs --meta')
  if (startTier > 0 && !meta) return bad('--start-tier needs --meta')
  const topTier = Math.max(0, ...(defs.prestige ?? []).map((t) => t.tier))
  if (startTier > topTier) return bad(`--start-tier ${startTier} is beyond the top prestige tier ${topTier}`)
  if (prestigeFlag !== null && !meta) return bad('--prestige and --no-prestige need --meta')
  // Measured on 2026-12-16 (plan 2026-12-16-prestige-tiers.md): every target holds, so ranking up is the --meta default.
  const prestige = meta && prestigeFlag !== false
  if (starveCritics && !(journey || meta || ruleCompare || spendCompare)) return bad('--starve-critics needs --journey')
  if (startLayout !== null && !(journey || meta || ruleCompare || spendCompare)) return bad('--start-layout needs --journey (use --layout for a plain run)')
  if (journey || meta || ruleCompare || spendCompare) {
    if (meta && !chain) return bad('--meta needs the chain (remove --no-chain)')
    if (ruleCompare && !chain) return bad('--rule-compare needs the chain (remove --no-chain)')
    if (ruleCompare && meta) return bad('--rule-compare runs on its own (remove --meta)')
    if (spendCompare && !chain) return bad('--spend-compare needs the chain (remove --no-chain)')
    if (spendCompare && (meta || ruleCompare)) return bad('--spend-compare runs on its own (remove --meta and --rule-compare)')
    if (pasta && pizza) return bad('--pasta cannot be combined with --pizza (both lines use the same tiles)')
    if (sushi && pizza) return bad('--sushi cannot be combined with --pizza (both lines use the same tiles)')
    if (sushi && pasta) return bad('--sushi cannot be combined with --pasta (both lines use the same tiles)')
    if (example > seeds) return bad(`--example ${example} is beyond --seeds ${seeds}`)
    return { ok: true, options: { mode: 'journey', seeds, cautious, throttle, upgrades, pass2, pro, trend, seasonal, drinks, catering, pizza, pizzaForSoup, pasta, sushi, dessert, away, dining, managers, fryer, chain, maxDays: maxDays ?? (chain ? 60 : 40), example, pause, meta, runs, prestige, startTier, fourthBranch, starterKit, kitOnly, rule, ruleCompare, spendCompare, startLayout, starveCritics } }
  }
  if (layout === undefined) return bad('--layout is required')
  if (seed === undefined) return bad('--seed is required')
  if (days === undefined) return bad('--days is required')
  return { ok: true, options: { mode: 'run', layout, seed, days, menu, speedtest, pause } }
}
